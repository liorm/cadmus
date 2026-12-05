/// <reference types="vite/client" />

interface ImportMetaEnv {
	readonly VITE_APP_VERSION: string;
	readonly VITE_APP_BUILD_ID: string;
	readonly VITE_APP_BUILT_AT: string;
	readonly VITE_ALLOWED_HOSTS?: string;
	readonly BASE_URL: string;
	readonly DEV: boolean;
	readonly PROD: boolean;
	readonly MODE: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
