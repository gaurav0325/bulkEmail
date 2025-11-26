const { createMockEvent, createMockContext } = require('../../utils/mocks');

// Create mock Supabase client
const mockSupabase = {
  auth: {
    signInWithPassword: jest.fn(),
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

const handler = require('../../../netlify/functions/auth-login').handler;

describe('auth-login function', () => {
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
      expect(body.error).toBe('Method not allowed');
    });
  });

  describe('Input Validation', () => {
    test('should reject request with missing email', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ password: 'Test123!' })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Email and password are required');
    });

    test('should reject request with missing password', async () => {
      const event = createMockEvent({
        body: JSON.stringify({ email: 'test@example.com' })
      });
      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Email and password are required');
    });
  });

  describe('User Authentication', () => {
    test('should reject login with invalid credentials', async () => {
      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid login credentials' }
      });

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'wrong@example.com',
          password: 'WrongPass123!'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(401);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Invalid email or password');
    });

    test('should successfully login with valid credentials', async () => {
      const mockUserId = 'user-123';
      const mockAccessToken = 'mock-access-token-xyz';

      // Mock successful authentication
      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: mockUserId,
            email: 'test@example.com',
            email_confirmed_at: new Date().toISOString()
          },
          session: {
            access_token: mockAccessToken
          }
        },
        error: null
      });

      // Mock user profile fetch
      const mockUserProfile = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: mockUserId,
            email: 'test@example.com',
            full_name: 'Test User',
            is_verified: true,
            last_login: null,
            profile_data: {}
          }
        })
      };

      // Mock update last login
      const mockUpdate = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: null, error: null })
      };

      // Mock companies fetch
      const mockCompanies = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: [] })
      };

      // Mock contacts fetch
      const mockContacts = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: [] })
      };

      // Mock email history fetch
      const mockEmailHistory = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: [] })
      };

      mockSupabase.from
        .mockReturnValueOnce(mockUserProfile)
        .mockReturnValueOnce(mockUpdate)
        .mockReturnValueOnce(mockCompanies)
        .mockReturnValueOnce(mockContacts)
        .mockReturnValueOnce(mockEmailHistory);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Test123!'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.message).toBe('Login successful');
      expect(body.user).toBeDefined();
      expect(body.user.email).toBe('test@example.com');
      expect(body.session).toBeDefined();
      expect(body.session.token).toBe(mockAccessToken);
      expect(body.userData).toBeDefined();
    });

    test('should handle rememberMe option correctly', async () => {
      const mockUserId = 'user-123';
      const mockAccessToken = 'mock-token';

      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: mockUserId, email: 'test@example.com' },
          session: { access_token: mockAccessToken }
        },
        error: null
      });

      const mockUserProfile = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: mockUserId,
            email: 'test@example.com',
            full_name: 'Test User',
            is_verified: true,
            last_login: null,
            profile_data: {}
          }
        })
      };

      const mockUpdate = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: null, error: null })
      };

      const mockEmpty = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: [] })
      };

      mockSupabase.from
        .mockReturnValueOnce(mockUserProfile)
        .mockReturnValueOnce(mockUpdate)
        .mockReturnValueOnce(mockEmpty)
        .mockReturnValueOnce(mockEmpty)
        .mockReturnValueOnce(mockEmpty);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Test123!',
          rememberMe: false
        })
      });

      const result = await handler(event, createMockContext());
      const body = JSON.parse(result.body);

      expect(body.session.rememberMe).toBe(false);
      // Verify expiry is shorter (24 hours vs 30 days)
      const timeDiff = body.session.expiresAt - Date.now();
      expect(timeDiff).toBeLessThan(25 * 60 * 60 * 1000); // Less than 25 hours
    });

    test('should lowercase email before login', async () => {
      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
          session: { access_token: 'token' }
        },
        error: null
      });

      const mockUserProfile = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: 'user-123',
            email: 'test@example.com',
            full_name: 'Test',
            is_verified: true,
            profile_data: {}
          }
        })
      };

      const mockUpdate = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({})
      };

      const mockEmpty = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: [] })
      };

      mockSupabase.from
        .mockReturnValueOnce(mockUserProfile)
        .mockReturnValueOnce(mockUpdate)
        .mockReturnValueOnce(mockEmpty)
        .mockReturnValueOnce(mockEmpty)
        .mockReturnValueOnce(mockEmpty);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'TEST@EXAMPLE.COM',
          password: 'Test123!'
        })
      });

      await handler(event, createMockContext());

      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'Test123!'
      });
    });

    test('should update last login timestamp', async () => {
      const mockUserId = 'user-123';

      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: mockUserId, email: 'test@example.com' },
          session: { access_token: 'token' }
        },
        error: null
      });

      const mockUserProfile = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: {
            id: mockUserId,
            email: 'test@example.com',
            full_name: 'Test',
            is_verified: true,
            profile_data: {}
          }
        })
      };

      const mockUpdate = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({})
      };

      const mockEmpty = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockResolvedValue({ data: [] })
      };

      mockSupabase.from
        .mockReturnValueOnce(mockUserProfile)
        .mockReturnValueOnce(mockUpdate)
        .mockReturnValueOnce(mockEmpty)
        .mockReturnValueOnce(mockEmpty)
        .mockReturnValueOnce(mockEmpty);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Test123!'
        })
      });

      await handler(event, createMockContext());

      expect(mockUpdate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          last_login: expect.any(String)
        })
      );
    });
  });

  describe('Error Handling', () => {
    test('should handle profile fetch error', async () => {
      mockSupabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: { id: 'user-123', email: 'test@example.com' },
          session: { access_token: 'token' }
        },
        error: null
      });

      const mockUserProfile = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { message: 'Profile not found' }
        })
      };

      mockSupabase.from.mockReturnValue(mockUserProfile);

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Test123!'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Failed to fetch user profile');
    });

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
      mockSupabase.auth.signInWithPassword.mockRejectedValue(
        new Error('Network error')
      );

      const event = createMockEvent({
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'Test123!'
        })
      });

      const result = await handler(event, createMockContext());

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.error).toContain('Internal server error');
    });
  });
});
