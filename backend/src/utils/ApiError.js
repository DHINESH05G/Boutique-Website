export class ApiError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} message Human-friendly message
   * @param {*} [details] Optional validation details
   * @param {string} [code] Optional machine-readable code
   */
  constructor(status, message, details = null, code = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.code = code;
  }
}
