/**
 * Test helper utilities
 */

/**
 * Validates email format
 */
const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validates password strength
 * Password should be at least 8 characters with uppercase, lowercase, and number
 */
const isStrongPassword = (password) => {
  if (password.length < 8) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/[a-z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  return true;
};

/**
 * Parse JSON response body
 */
const parseResponseBody = (response) => {
  if (typeof response.body === 'string') {
    return JSON.parse(response.body);
  }
  return response.body;
};

/**
 * Create mock file buffer for testing
 */
const createMockFileBuffer = (content) => {
  return Buffer.from(content);
};

/**
 * Wait for async operations
 */
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Extract variables from template string
 */
const extractTemplateVariables = (template) => {
  const regex = /\{\{(\w+)\}\}/g;
  const variables = [];
  let match;
  while ((match = regex.exec(template)) !== null) {
    variables.push(match[1]);
  }
  return variables;
};

/**
 * Replace template variables
 */
const replaceTemplateVariables = (template, data) => {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return data[key] !== undefined ? data[key] : match;
  });
};

module.exports = {
  isValidEmail,
  isStrongPassword,
  parseResponseBody,
  createMockFileBuffer,
  wait,
  extractTemplateVariables,
  replaceTemplateVariables
};
