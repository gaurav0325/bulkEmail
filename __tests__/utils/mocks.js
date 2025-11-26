/**
 * Mock utilities for testing
 */

// Mock Supabase client
const createMockSupabaseClient = () => ({
  auth: {
    signUp: jest.fn(),
    signInWithPassword: jest.fn(),
    getSession: jest.fn(),
    signOut: jest.fn()
  },
  from: jest.fn((table) => ({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    upsert: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis()
  }))
});

// Mock Nodemailer transporter
const createMockTransporter = () => ({
  sendMail: jest.fn().mockResolvedValue({
    messageId: 'mock-message-id',
    accepted: ['test@example.com'],
    rejected: [],
    response: '250 OK'
  }),
  verify: jest.fn().mockResolvedValue(true)
});

// Mock Netlify event
const createMockEvent = (overrides = {}) => ({
  httpMethod: 'POST',
  headers: {
    'content-type': 'application/json'
  },
  body: null,
  isBase64Encoded: false,
  ...overrides
});

// Mock Netlify context
const createMockContext = () => ({
  callbackWaitsForEmptyEventLoop: false,
  functionName: 'test-function',
  functionVersion: '1',
  memoryLimitInMB: '1024',
  logGroupName: 'test-log-group',
  logStreamName: 'test-log-stream',
  clientContext: undefined,
  identity: undefined
});

// Helper to create mock successful response
const mockSuccessResponse = (data, statusCode = 200) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*'
  },
  body: JSON.stringify(data)
});

// Helper to create mock error response
const mockErrorResponse = (message, statusCode = 400) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*'
  },
  body: JSON.stringify({ error: message })
});

// Mock valid user data
const mockValidUser = {
  email: 'test@example.com',
  password: 'StrongPassword123!',
  name: 'Test User'
};

// Mock contact data
const mockContact = {
  firstName: 'John',
  lastName: 'Doe',
  email: 'john.doe@example.com',
  company: 'Acme Corp',
  country: 'USA'
};

// Mock email template
const mockEmailTemplate = {
  subject: 'Hello {{firstName}}',
  body: 'Dear {{firstName}} {{lastName}},\n\nGreetings from {{company}}!\n\nBest regards'
};

module.exports = {
  createMockSupabaseClient,
  createMockTransporter,
  createMockEvent,
  createMockContext,
  mockSuccessResponse,
  mockErrorResponse,
  mockValidUser,
  mockContact,
  mockEmailTemplate
};
