const { createMockEvent, createMockContext } = require('../../utils/mocks');

// Create mock transporter
const mockTransporter = {
  verify: jest.fn().mockResolvedValue(true),
  sendMail: jest.fn().mockResolvedValue({
    messageId: 'mock-message-id',
    accepted: ['recipient@example.com'],
    rejected: []
  }),
  close: jest.fn()
};

// Mock nodemailer before requiring the function
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => mockTransporter)
}));

const nodemailer = require('nodemailer');

// Store original env
const originalEnv = process.env;

// Setup env variables before requiring handler
process.env.SMTP_USERNAME = 'test@zoho.com';
process.env.SMTP_PASSWORD = 'test-password';
process.env.FROM_EMAIL = 'test@example.com';
process.env.FROM_NAME = 'Test Sender';

const handler = require('../../../netlify/functions/send-bulk-emails-zoho').handler;

describe('send-bulk-emails-zoho function', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Reset environment variables for each test
    process.env.SMTP_USERNAME = 'test@zoho.com';
    process.env.SMTP_PASSWORD = 'test-password';
    process.env.FROM_EMAIL = 'test@example.com';
    process.env.FROM_NAME = 'Test Sender';

    // Reset mock implementations
    mockTransporter.verify.mockResolvedValue(true);
    mockTransporter.sendMail.mockResolvedValue({
      messageId: 'mock-message-id',
      accepted: ['recipient@example.com'],
      rejected: []
    });
  });

  describe('HTTP Method Validation', () => {
    test('should handle OPTIONS request (CORS preflight)', async () => {
      const event = createMockEvent({ httpMethod: 'OPTIONS' });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      expect(result.headers['Access-Control-Allow-Origin']).toBe('*');
    });

    test('should reject non-POST requests', async () => {
      const event = createMockEvent({ httpMethod: 'GET' });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(405);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('Method not allowed');
    });
  });

  describe('Input Validation', () => {
    test('should reject request with no body', async () => {
      const event = createMockEvent({ body: null });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
    });

    test('should reject invalid emails array', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ emails: 'not-an-array' })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('Invalid emails array');
    });

    test('should reject missing emails field', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ data: 'something' })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
    });
  });

  describe('SMTP Configuration', () => {
    test('should reject request when SMTP credentials are missing', async () => {
      delete process.env.SMTP_USERNAME;
      delete process.env.SMTP_PASSWORD;

      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            {
              to_email: 'test@example.com',
              subject: 'Test',
              content: 'Test content'
            }
          ]
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toContain('SMTP credentials not configured');
      expect(body.setup_required).toBeDefined();
    });

    test('should configure Zoho Pro SMTP with correct settings', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            {
              to_email: 'test@example.com',
              subject: 'Test',
              content: 'Test content'
            }
          ]
        })
      });

      await handler(event, createMockContext());

      expect(nodemailer.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          host: 'smtppro.zoho.com',
          port: 587,
          secure: false,
          auth: {
            user: 'test@zoho.com',
            pass: 'test-password'
          },
          pool: true,
          rateLimit: 10
        })
      );
    });

    test('should verify SMTP connection before sending', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            {
              to_email: 'test@example.com',
              subject: 'Test',
              content: 'Test content'
            }
          ]
        })
      });

      await handler(event, createMockContext());

      expect(mockTransporter.verify).toHaveBeenCalled();
    });

    test('should handle SMTP verification failure', async () => {
      mockTransporter.verify.mockRejectedValue({
        code: 'EAUTH',
        message: 'Authentication failed'
      });

      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            {
              to_email: 'test@example.com',
              subject: 'Test',
              content: 'Test content'
            }
          ]
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toContain('authentication failed');
    });
  });

  describe('Email Sending', () => {
    test('should successfully send single email', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            {
              to_email: 'recipient@example.com',
              subject: 'Test Subject',
              content: 'Test content',
              from_email: 'sender@example.com',
              from_name: 'Test Sender'
            }
          ]
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.summary.total).toBe(1);
      expect(body.summary.sent).toBe(1);
      expect(body.summary.failed).toBe(0);
      expect(body.summary.success_rate).toBe(100);
    });

    test('should send multiple emails with correct format', async () => {
      const emails = [
        {
          to_email: 'recipient1@example.com',
          subject: 'Subject 1',
          content: 'Content 1',
          from_email: 'sender@example.com',
          from_name: 'Sender Name'
        },
        {
          to_email: 'recipient2@example.com',
          subject: 'Subject 2',
          content: 'Content 2'
        }
      ];

      const event = createMockEvent({
        body: JSON.stringify({ emails })
      });

      await handler(event, createMockContext());

      expect(mockTransporter.sendMail).toHaveBeenCalledTimes(2);

      // Verify first email
      expect(mockTransporter.sendMail).toHaveBeenNthCalledWith(1,
        expect.objectContaining({
          to: 'recipient1@example.com',
          subject: 'Subject 1',
          text: 'Content 1',
          from: 'Sender Name <sender@example.com>'
        })
      );

      // Verify second email uses defaults
      expect(mockTransporter.sendMail).toHaveBeenNthCalledWith(2,
        expect.objectContaining({
          to: 'recipient2@example.com',
          subject: 'Subject 2',
          from: expect.stringContaining('Test Sender')
        })
      );
    });

    test('should convert text content to HTML', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            {
              to_email: 'test@example.com',
              subject: 'Test',
              content: 'Line 1\nLine 2\nLine 3'
            }
          ]
        })
      });

      await handler(event, createMockContext());

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'Line 1\nLine 2\nLine 3',
          html: 'Line 1<br>Line 2<br>Line 3'
        })
      );
    });

    test('should handle individual email failures gracefully', async () => {
      mockTransporter.sendMail
        .mockResolvedValueOnce({ messageId: 'msg-1' })
        .mockRejectedValueOnce(new Error('Invalid recipient'))
        .mockResolvedValueOnce({ messageId: 'msg-3' });

      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'valid1@example.com', subject: 'Test', content: 'Test' },
            { to_email: 'invalid@example.com', subject: 'Test', content: 'Test' },
            { to_email: 'valid2@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(true);
      expect(body.summary.sent).toBe(2);
      expect(body.summary.failed).toBe(1);
      expect(body.summary.success_rate).toBe(67);
      expect(body.results).toHaveLength(3);
      expect(body.results[1].success).toBe(false);
      expect(body.results[1].error).toBe('Invalid recipient');
    });

    test('should implement rate limiting between emails', async () => {
      jest.useFakeTimers();

      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'test1@example.com', subject: 'Test', content: 'Test' },
            { to_email: 'test2@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      const handlerPromise = handler(event, createMockContext());

      // Fast-forward through delays
      await jest.runAllTimersAsync();

      const result = await handlerPromise;
      const body = JSON.parse(result.body);

      expect(body.summary.sent).toBe(2);

      jest.useRealTimers();
    });

    test('should close transporter after sending', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'test@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      await handler(event, createMockContext());

      expect(mockTransporter.close).toHaveBeenCalled();
    });

    test('should include message IDs in successful results', async () => {
      mockTransporter.sendMail.mockResolvedValue({
        messageId: '<unique-msg-id@zoho.com>',
        accepted: ['recipient@example.com']
      });

      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'recipient@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.results[0].messageId).toBe('<unique-msg-id@zoho.com>');
    });
  });

  describe('Error Handling', () => {
    test('should handle malformed JSON', async () => {
      const event = createMockEvent({
        body: 'invalid json'
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
    });

    test('should provide helpful error messages for authentication failure', async () => {
      mockTransporter.verify.mockRejectedValue({
        code: 'EAUTH',
        message: 'Invalid credentials'
      });

      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'test@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(false);
      expect(body.message).toContain('authentication failed');
      expect(body.error_code).toBe('EAUTH');
      expect(body.troubleshooting).toBeDefined();
      expect(Array.isArray(body.troubleshooting)).toBe(true);
    });

    test('should handle connection errors', async () => {
      mockTransporter.verify.mockRejectedValue({
        code: 'ECONNECTION',
        message: 'Connection timeout'
      });

      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'test@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(false);
      expect(body.message).toContain('Cannot connect');
      expect(body.server).toBe('smtppro.zoho.com');
    });
  });

  describe('Email Format and Headers', () => {
    test('should include proper email headers', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'test@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      await handler(event, createMockContext());

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Mailer': expect.any(String),
            'X-Priority': '3'
          })
        })
      );
    });

    test('should use environment FROM_EMAIL and FROM_NAME when not provided', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          emails: [
            { to_email: 'test@example.com', subject: 'Test', content: 'Test' }
          ]
        })
      });

      await handler(event, createMockContext());

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'Test Sender <test@example.com>'
        })
      );
    });
  });
});
