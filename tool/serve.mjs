// SPDX-License-Identifier: Apache-2.0
import {createWalletWebServer} from './wallet-web-server.mjs';
export {CSP} from './wallet-web-server.mjs';
const port=Number(process.env.WALLET_PREVIEW_PORT||3891);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid local preview port.');
const server=await createWalletWebServer({publicOrigin:'http://127.0.0.1:'+port});
server.listen(port,'127.0.0.1',()=>console.log('YLDX Wallet preview http://127.0.0.1:'+port));
