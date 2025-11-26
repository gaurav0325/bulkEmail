const { createMockEvent, createMockContext, mockValidUser } = require('../../utils/mocks');

// Create mock Supabase client
const mockSupabase = {
  auth: {
    signUp: jest.fn(),
    admin: {
      updateUserById: jest.fn()
    }
  },
  from: jest.fn()
};

// Mock Supabase before requiring the function
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => mockSupabase)
}));

// Mock environment variables
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

const handler = require('../../../netlify/functions/auth-register').handler;

describe('auth-register function', () => {
  beforeEach(() => {
    // Clear all mocks
    jest.clearAllMocks();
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
      expect(body.error).toBe('Method not allowed');
    });
  });

  describe('Input Validation', () => {
    test('should reject request with missing email', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ password: 'Test123!', fullName: 'Test User' })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Missing required fields');
    });

    test('should reject request with missing password', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ email: 'test@example.com', fullName: 'Test User' })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Missing required fields');
    });

    test('should reject request with missing fullName', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ email: 'test@example.com', password: 'Test123!' })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Missing required fields');
    });

    test('should reject invalid email format', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          email: 'invalid-email',
          password: 'Test123!',
          fullName: 'Test User'
        })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Invalid email format');
    });

    test('should reject password shorter than 8 characters', async () => {
      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Short1',
          fullName: 'Test User'
        })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('at least 8 characters');
    });
  });

  describe('User Registration', () => {
    test('should reject registration for existing user', async () => {
      // Mock user already exists
      const mockSelect = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: { id: 'existing-user-id' } })
      };
      mockSupabase.from.mockReturnValue(mockSelect);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'existing@example.com',
          password: 'Test123!',
          fullName: 'Existing User'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(409);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('already exists');
    });

    test('should successfully register new user', async () => {
      // Mock no existing user
      const mockSelect = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: null })
      };

      // Mock successful signup
      mockSupabase.auth.signUp.mockResolvedValue({
        data: {
          user: {
            id: 'new-user-id',
            email: 'newuser@example.com',
            email_confirmed_at: null
          }
        },
        error: null
      });

      // Mock successful profile insert
      const mockInsert = {
        insert: jest.fn().mockResolvedValue({ error: null })
      };

      // Mock auto-confirm
      mockSupabase.auth.admin.updateUserById.mockResolvedValue({ error: null });

      mockSupabase.from.mockReturnValueOnce(mockSelect).mockReturnValueOnce(mockInsert);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'newuser@example.com',
          password: 'NewPass123!',
          fullName: 'New User'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.user).toBeDefined();
      expect(body.user.email).toBe('newuser@example.com');
      expect(body.user.fullName).toBe('New User');
    });

    test('should handle Supabase auth error', async () => {
      // Mock no existing user
      const mockSelect = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: null })
      };

      // Mock signup error
      mockSupabase.auth.signUp.mockResolvedValue({
        data: null,
        error: { message: 'Password is too weak' }
      });

      mockSupabase.from.mockReturnValue(mockSelect);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'weakpass',
          fullName: 'Test User'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Password is too weak');
    });

    test('should lowercase email before registration', async () => {
      const mockSelect = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: null })
      };

      mockSupabase.auth.signUp.mockResolvedValue({
        data: {
          user: {
            id: 'new-user-id',
            email: 'uppercase@example.com',
            email_confirmed_at: new Date().toISOString()
          }
        },
        error: null
      });

      const mockInsert = {
        insert: jest.fn().mockResolvedValue({ error: null })
      };

      mockSupabase.from.mockReturnValueOnce(mockSelect).mockReturnValueOnce(mockInsert);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'UPPERCASE@EXAMPLE.COM',
          password: 'Test123!',
          fullName: 'Test User'
        })
      });

      await handler(event, createMockContext());

      expect(mockSupabase.auth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'uppercase@example.com'
        })
      );
    });
  });

  describe('Error Handling', () => {
    test('should handle malformed JSON', async () => {
      const event = createMockEvent({
        body: 'invalid json'
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Internal server error');
    });

    test('should handle unexpected errors gracefully', async () => {
      mockSupabase.from.mockImplementation(() => {
        throw new Error('Database connection failed');
      });

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Test123!',
          fullName: 'Test User'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Internal server error');
    });
  });
});
