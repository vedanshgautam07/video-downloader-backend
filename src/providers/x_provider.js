import { BaseProvider } from './base_provider.js';
export class XProvider extends BaseProvider {
  constructor() { super('x'); }
  async inspect(url) {
    // Implement against the X API tier and media fields available to your app/token.
    return super.inspect(url);
  }
}
