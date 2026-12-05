import { BaseProvider } from './base_provider.js';
export class SnapchatProvider extends BaseProvider {
  constructor() { super('snapchat'); }
  async inspect(url) {
    // Snap Kit is not a general URL-to-file download API.
    // Add supported Login Kit / Creative Kit / user-authorized export flows as applicable.
    return super.inspect(url);
  }
}
