const { createMockEvent, createMockContext } = require('../../utils/mocks');

// Create mock XLSX functions
const mockXLSX = {
  read: jest.fn(),
  utils: {
    sheet_to_json: jest.fn()
  }
};

// Mock XLSX before requiring the function
jest.mock('xlsx', () => mockXLSX);

const handler = require('../../../netlify/functions/upload-excel').handler;

describe('upload-excel function', () => {
  beforeEach(() => {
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
      expect(body.success).toBe(false);
      expect(body.message).toBe('Method not allowed');
    });
  });

  describe('Input Validation', () => {
    test('should reject request with no content', async () => {
      const event = createMockEvent({
        body: JSON.stringify({})
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toBe('No file content provided');
    });

    test('should reject request with null content', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ content: null })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
    });
  });

  describe('Excel File Processing', () => {
    test('should successfully process valid Excel file with contacts', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: {
          Sheet1: {}
        }
      };

      const mockData = [
        {
          Name: 'John Doe',
          Email: 'john@example.com',
          Company: 'Acme Corp',
          Country: 'USA'
        },
        {
          Name: 'Jane Smith',
          Email: 'jane@example.com',
          Company: 'Tech Inc',
          Country: 'UK'
        }
      ];

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue(mockData);

      const base64Content = Buffer.from('mock-excel-content').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.message).toContain('Successfully processed 2 contacts');
      expect(body.data).toHaveLength(2);
      expect(body.data[0].email).toBe('john@example.com');
      expect(body.data[0].contact_person).toBe('John Doe');
      expect(body.data[0].firm).toBe('Acme Corp');
    });

    test('should normalize column names to lowercase', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      const mockData = [
        {
          'EMAIL': 'test@example.com',
          'NAME': 'Test User',
          'COMPANY': 'Test Co'
        }
      ];

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue(mockData);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(true);
      expect(body.data[0].email).toBe('test@example.com');
      expect(body.data[0].contact_person).toBe('Test User');
      expect(body.data[0].firm).toBe('Test Co');
    });

    test('should handle multiple column name variations', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      const mockData = [
        {
          'E-mail': 'user1@example.com',
          'Contact Name': 'User One',
          'Company Name': 'Company A'
        },
        {
          'Email Address': 'user2@example.com',
          'Person': 'User Two',
          'Organization': 'Company B'
        },
        {
          'mail': 'user3@example.com',
          'name': 'User Three',
          'firm': 'Company C'
        }
      ];

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue(mockData);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(true);
      expect(body.data).toHaveLength(3);
      expect(body.data[0].email).toBe('user1@example.com');
      expect(body.data[1].email).toBe('user2@example.com');
      expect(body.data[2].email).toBe('user3@example.com');
    });

    test('should filter out entries without valid email addresses', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      const mockData = [
        {
          Name: 'Valid User',
          Email: 'valid@example.com',
          Company: 'Valid Corp'
        },
        {
          Name: 'No Email User',
          Email: '',
          Company: 'No Email Corp'
        },
        {
          Name: 'Invalid Email User',
          Email: 'not-an-email',
          Company: 'Invalid Email Corp'
        },
        {
          Name: 'Another Valid',
          Email: 'another@example.com',
          Company: 'Another Corp'
        }
      ];

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue(mockData);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(true);
      expect(body.data).toHaveLength(2);
      expect(body.data[0].email).toBe('valid@example.com');
      expect(body.data[1].email).toBe('another@example.com');
    });

    test('should process multiple worksheets', async () => {
      const mockWorkbook = {
        SheetNames: ['Contacts1', 'Contacts2'],
        Sheets: {
          Contacts1: {},
          Contacts2: {}
        }
      };

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json
        .mockReturnValueOnce([
          { Email: 'sheet1-user1@example.com', Name: 'Sheet1 User1' }
        ])
        .mockReturnValueOnce([
          { Email: 'sheet2-user1@example.com', Name: 'Sheet2 User1' }
        ]);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(true);
      expect(body.data).toHaveLength(2);
      expect(body.data[0].email).toBe('sheet1-user1@example.com');
      expect(body.data[1].email).toBe('sheet2-user1@example.com');
    });

    test('should extract all standard contact fields', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      const mockData = [
        {
          Email: 'john@example.com',
          Name: 'John Doe',
          Company: 'Acme Corp',
          Country: 'USA',
          Address: '123 Main St',
          Phone: '+1-555-1234',
          City: 'New York',
          State: 'NY'
        }
      ];

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue(mockData);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.data[0]).toEqual({
        email: 'john@example.com',
        contact_person: 'John Doe',
        firm: 'Acme Corp',
        country: 'USA',
        address: '123 Main St',
        phone: '+1-555-1234',
        city: 'New York',
        state: 'NY'
      });
    });

    test('should handle columns with extra whitespace', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      const mockData = [
        {
          '  Email  ': 'test@example.com',
          '  Name  ': 'Test User'
        }
      ];

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue(mockData);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.success).toBe(true);
      expect(body.data[0].email).toBe('test@example.com');
    });

    test('should return error when no valid contacts found', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      const mockData = [
        { Name: 'User Without Email', Company: 'Some Corp' },
        { Email: 'invalid-email', Name: 'User With Invalid Email' }
      ];

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue(mockData);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toContain('No valid contacts found');
    });
  });

  describe('Error Handling', () => {
    test('should handle malformed base64 content', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ content: 'not-valid-base64!@#$' })
      });

      mockXLSX.read.mockImplementation(() => {
        throw new Error('Invalid base64 string');
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toContain('Failed to process Excel file');
    });

    test('should handle corrupted Excel file', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ content: Buffer.from('corrupted').toString('base64') })
      });

      mockXLSX.read.mockImplementation(() => {
        throw new Error('Corrupted workbook');
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
    });

    test('should handle malformed JSON in request body', async () => {
      const event = createMockEvent({
        body: 'invalid json'
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
    });

    test('should handle empty Excel file', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue([]);

      const base64Content = Buffer.from('test').toString('base64');
      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(false);
      expect(body.message).toContain('No valid contacts found');
    });
  });

  describe('Base64 Decoding', () => {
    test('should correctly decode base64 content', async () => {
      const mockWorkbook = {
        SheetNames: ['Sheet1'],
        Sheets: { Sheet1: {} }
      };

      mockXLSX.read.mockReturnValue(mockWorkbook);
      mockXLSX.utils.sheet_to_json.mockReturnValue([
        { Email: 'test@example.com', Name: 'Test' }
      ]);

      const originalContent = 'test-excel-file-content';
      const base64Content = Buffer.from(originalContent).toString('base64');

      const event = createMockEvent({
        body: JSON.stringify({ content: base64Content })
      });

      await handler(event, createMockContext());

      expect(mockXLSX.read).toHaveBeenCalledWith(
        expect.any(Buffer),
        expect.objectContaining({ type: 'buffer' })
      );
    });
  });
});
