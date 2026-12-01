function normalizeMethod(method) {
  return method.toUpperCase();
}

function compilePath(path) {
  const names = [];
  const pattern = path
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        names.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');

  return { names, regex: new RegExp(`^${pattern || '/'}$`) };
}

export class Router {
  #routes = [];

  add(method, path, handler) {
    if (typeof handler !== 'function') throw new TypeError('handler must be a function');
    this.#routes.push({ method: normalizeMethod(method), path, handler, ...compilePath(path) });
    return this;
  }

  get(path, handler) { return this.add('GET', path, handler); }
  post(path, handler) { return this.add('POST', path, handler); }
  put(path, handler) { return this.add('PUT', path, handler); }
  patch(path, handler) { return this.add('PATCH', path, handler); }
  delete(path, handler) { return this.add('DELETE', path, handler); }

  match(method, path) {
    const route = this.#routes.find((candidate) => candidate.method === normalizeMethod(method)
      && candidate.regex.test(path));
    if (!route) return null;

    const match = route.regex.exec(path);
    const params = Object.fromEntries(route.names.map((name, index) => [name, decodeURIComponent(match[index + 1])]));
    return { handler: route.handler, params };
  }

  async handle(request, response) {
    const match = this.match(request.method, new URL(request.url, 'http://localhost').pathname);
    if (!match) return false;
    request.params = match.params;
    await match.handler(request, response);
    return true;
  }
}

export function createRouter() {
  return new Router();
}
