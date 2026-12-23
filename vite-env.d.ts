/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Адрес прокси к Яндекс Погоде для всех посетителей сайта (необязательно). */
  readonly VITE_YANDEX_PROXY_URL?: string;
}
