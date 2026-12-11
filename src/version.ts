/** Vite 在构建时从 package.json 注入，不要在界面里手写版本号。 */
declare const __APP_VERSION__: string;

export const APP_VERSION: string = __APP_VERSION__;
