/**
 * 内网代理适配：Node 的全局 fetch 不读 http_proxy/https_proxy 环境变量，
 * 统一通过 undici ProxyAgent 显式走代理；代理 URL 缺协议前缀时自动补 http://，
 * socks 协议不支持则退回直连。
 */
import { fetch as undiciFetch, ProxyAgent, type Dispatcher, type RequestInit as UndiciRequestInit } from 'undici';

/** 目标主机是否命中 no_proxy */
function isNoProxyHost(host: string): boolean {
  const list = (process.env.no_proxy || process.env.NO_PROXY || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.some((item) => host === item || host.endsWith('.' + item) || host.endsWith(item));
}

/** 规范化代理 URL：补协议、丢弃不支持的 socks */
function normalizeProxyUrl(raw: string): string | null {
  let url = raw.trim();
  if (!url) return null;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(url)) url = 'http://' + url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol.startsWith('socks')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

let cachedDispatcher: Dispatcher | undefined | null = null;

/** 根据目标 URL 与环境变量返回代理 Dispatcher（无代理或命中 no_proxy 时返回 undefined） */
export function getProxyDispatcher(targetUrl: string): Dispatcher | undefined {
  if (cachedDispatcher !== null) return cachedDispatcher ?? undefined;
  let dispatcher: Dispatcher | undefined;
  try {
    const target = new URL(targetUrl);
    if (!isNoProxyHost(target.hostname)) {
      const raw =
        (target.protocol === 'http:'
          ? process.env.http_proxy || process.env.HTTP_PROXY
          : process.env.https_proxy || process.env.HTTPS_PROXY) || '';
      const proxyUrl = normalizeProxyUrl(raw);
      if (proxyUrl) {
        dispatcher = new ProxyAgent({ uri: proxyUrl });
      }
    }
  } catch {
    dispatcher = undefined;
  }
  cachedDispatcher = dispatcher ?? null;
  return dispatcher;
}

/** 带代理支持的 fetch 封装（供服务端请求外部 API 使用） */
export async function proxyFetch(url: string, init: UndiciRequestInit = {}): Promise<Response> {
  const dispatcher = getProxyDispatcher(url);
  return (await undiciFetch(url, { ...init, dispatcher })) as unknown as Response;
}

export { undiciFetch };
