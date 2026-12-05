import { BaseProvider } from './base_provider.js';
export class FacebookProvider extends BaseProvider {
  constructor() { super('facebook'); }
  async inspect(url) {
    // Implement Graph API lookup for an authorized Page/video object and granted permissions.
    return super.inspect(url);
  }
}
