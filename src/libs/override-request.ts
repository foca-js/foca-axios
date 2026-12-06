import {
  Axios,
  AxiosRequestConfig,
  mergeConfig,
  type AxiosInstance,
  type AxiosResponse,
} from 'axios';

export interface FocaAxiosPromise<T = any, D = any> extends Promise<T> {
  /**
   * 返回axios原始的response格式
   * @see AxiosResponse
   */
  toRaw: () => Promise<AxiosResponse<T, D>>;
}

/** axios 1.22+ 起这些方法是 async，会再包一层 Promise，丢掉 request() 上的 toRaw */
const METHODS_WITHOUT_DATA = ['delete', 'get', 'head', 'options'] as const;
const METHODS_WITH_DATA = ['post', 'put', 'patch', 'query'] as const;

export const overrideRequest = (instance: AxiosInstance) => {
  const replaced = new Set<string>([
    'request',
    ...METHODS_WITHOUT_DATA,
    ...METHODS_WITH_DATA,
    ...METHODS_WITH_DATA.filter((method) => method !== 'query').map(
      (method) => `${method}Form`,
    ),
  ]);

  // 真实的上下文 context = new Axios()，但是未暴露出来，导致 instance.request 与 context.request 不是同一个。
  for (const key of Object.keys(Axios.prototype)) {
    // @ts-expect-error
    const fn = Axios.prototype[key];
    if (replaced.has(key) || typeof fn !== 'function') continue;
    Object.defineProperty(instance, key, {
      get: () => fn.bind(instance),
      enumerable: true,
    });
  }

  instance.request = function overrideRequest(cfg?: AxiosRequestConfig<any>) {
    let shouldUnwrap = true;
    const promise = Axios.prototype.request.call(instance, cfg || {}).then((response) => {
      return shouldUnwrap ? (response as AxiosResponse).data : response;
    }) as FocaAxiosPromise;

    promise.toRaw = function toRawResponse() {
      shouldUnwrap = false;
      return promise;
    };

    return promise;
  };

  // 同步别名，直接返回带 toRaw 的 request() Promise。用 defineProperty 避开联合方法签名的赋值检查
  const alias = (name: string, fn: (...args: any[]) => FocaAxiosPromise) => {
    Object.defineProperty(instance, name, {
      value: fn,
      writable: true,
      enumerable: true,
    });
  };

  for (const method of METHODS_WITHOUT_DATA) {
    alias(method, (url: string, config?: AxiosRequestConfig) => {
      return instance.request(
        mergeConfig(config || {}, {
          method,
          url,
          data: config && Object.hasOwn(config, 'data') ? config.data : undefined,
        }),
      );
    });
  }

  for (const method of METHODS_WITH_DATA) {
    alias(method, (url: string, data?: unknown, config?: AxiosRequestConfig) => {
      return instance.request(mergeConfig(config || {}, { method, url, data }));
    });
    if (method === 'query') continue;
    alias(`${method}Form`, (url: string, data?: unknown, config?: AxiosRequestConfig) => {
      return instance.request(
        mergeConfig(config || {}, {
          method,
          url,
          data,
          headers: { 'Content-Type': 'multipart/form-data' },
        }),
      );
    });
  }
};
