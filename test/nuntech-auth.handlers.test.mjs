// Executa o route handler e o middleware direto do código-fonte (TypeScript via
// type stripping do Node) para medir cobertura; o contrato HTTP fica em nuntech-auth.test.mjs.
import { afterEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import * as route from '../src/app/nuntech-auth/[[...hash]]/route.ts'
import { middleware, config } from '../src/middleware.ts'

const HASH = '5ff40ff3a44a7003ec17b6875f83ccfcbda6e7731a84d229a77451c5b0faca14'
const NUNTECH = 'https://security.nuntech.dev.br'
const URL_OK = `https://geovanne-meloni.vercel.app/nuntech-auth/${HASH}`

const req = (url, headers = {}) => new Request(url, { headers })

describe('route handler', () => {
  afterEach(() => {
    process.env.NUNTECH_SCAN_HASH = HASH
  })

  test('GET correto devolve o hash com CORS só para a Nuntech', async () => {
    process.env.NUNTECH_SCAN_HASH = HASH
    const res = route.GET(req(URL_OK, { Origin: NUNTECH }))
    assert.equal(res.status, 200)
    assert.equal(await res.text(), HASH)
    assert.equal(res.headers.get('access-control-allow-origin'), NUNTECH)

    const other = route.GET(req(URL_OK, { Origin: 'https://evil.example' }))
    assert.equal(other.headers.get('access-control-allow-origin'), null)
  })

  test('GET com mesmo tamanho mas conteúdo diferente -> 404', async () => {
    const res = route.GET(req(URL_OK.slice(0, -1) + '0'))
    assert.equal(res.status, 404)
    assert.equal(await res.text(), '')
  })

  test('GET com tamanho diferente -> 404', () => {
    assert.equal(route.GET(req(`${URL_OK}0`)).status, 404)
  })

  test('sem NUNTECH_SCAN_HASH usa o hash fixo', async () => {
    delete process.env.NUNTECH_SCAN_HASH
    const res = route.GET(req(URL_OK))
    assert.equal(res.status, 200)
    assert.equal(await res.text(), HASH)
    assert.equal(route.GET(req('https://x.test/nuntech-auth/')).status, 404)
  })

  test('NUNTECH_SCAN_HASH definida substitui o hash fixo', async () => {
    process.env.NUNTECH_SCAN_HASH = 'outro-hash'
    assert.equal(route.GET(req(URL_OK)).status, 404)
    const res = route.GET(req('https://x.test/nuntech-auth/outro-hash'))
    assert.equal(await res.text(), 'outro-hash')
  })

  test('OPTIONS: 204 só com hash certo e origem da Nuntech', () => {
    assert.equal(route.OPTIONS(req(URL_OK, { Origin: NUNTECH })).status, 204)
    assert.equal(route.OPTIONS(req(URL_OK, { Origin: 'https://evil.example' })).status, 404)
    assert.equal(route.OPTIONS(req(URL_OK)).status, 404)
    assert.equal(route.OPTIONS(req(`${URL_OK}0`, { Origin: NUNTECH })).status, 404)
  })

  test('HEAD, POST, PUT, PATCH e DELETE -> 404', () => {
    for (const method of ['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      assert.equal(route[method]().status, 404, method)
    }
  })

  test('rota é dinâmica e roda em Node', () => {
    assert.equal(route.dynamic, 'force-dynamic')
    assert.equal(route.runtime, 'nodejs')
  })
})

describe('middleware de barra final', () => {
  const run = (path) => middleware(new Request(`https://site.test${path}`))

  test('não mexe em /, em paths sem barra final nem em /nuntech-auth/*', () => {
    assert.equal(run('/'), undefined)
    assert.equal(run('/sobre'), undefined)
    assert.equal(run('/nuntech-auth/'), undefined)
    assert.equal(run(`/nuntech-auth/${HASH}/`), undefined)
  })

  test('redireciona barra final com 308 preservando a query', () => {
    const res = run('/sobre/?a=1')
    assert.equal(res.status, 308)
    assert.equal(res.headers.get('location'), 'https://site.test/sobre?a=1')
  })

  test('matcher ignora assets do Next', () => {
    assert.equal(config.matcher, '/((?!_next/).*)')
  })
})
