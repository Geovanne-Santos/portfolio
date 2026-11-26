// Testes da rota de verificação de posse da Nuntech, contra a app real
// (roteador + middleware do Next, build de produção em .next).
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import next from 'next'

const HASH = '330f2aaa9eba9674cf57b7b4bb800c5576cf384b304869d02ab37596796c0439'
const NUNTECH = 'https://security.nuntech.dev.br'
const PROOF = `/nuntech-auth/${HASH}`


let server
let base

before(async () => {
  const app = next({ dev: false, dir: new URL('..', import.meta.url).pathname, quiet: true })
  await app.prepare()
  const handle = app.getRequestHandler()
  server = createServer((req, res) => handle(req, res))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

after(() => new Promise((resolve) => server.close(resolve)))

async function request(path, { method = 'GET', headers = {} } = {}) {
  const res = await fetch(base + path, { method, headers, redirect: 'manual' })
  return { status: res.status, headers: res.headers, body: await res.text() }
}

function corsHeaderNames(res) {
  return [...res.headers.keys()].filter((name) => name.startsWith('access-control-'))
}

function assertNoWildcard(res) {
  assert.notEqual(res.headers.get('access-control-allow-origin'), '*')
}

function assertEmpty404(res) {
  assert.equal(res.status, 404)
  assert.equal(res.body, '')
  assert.deepEqual(corsHeaderNames(res), [])
  assertNoWildcard(res)
}

function assertProof(res) {
  assert.equal(res.status, 200)
  assert.equal(res.body, HASH)
  assertNoWildcard(res)
}

describe('prova de posse', () => {
  test('#1 GET com hash correto -> 200 e corpo exatamente igual ao hash', async () => {
    assertProof(await request(PROOF))
  })

  test('#2 Content-Type começa com text/plain', async () => {
    const res = await request(PROOF)
    assert.equal(res.headers.get('content-type'), 'text/plain; charset=utf-8')
  })

  test('#3 Cache-Control contém no-store', async () => {
    const res = await request(PROOF)
    assert.match(res.headers.get('cache-control'), /no-store/)
  })

  test('#4 sem Set-Cookie e sem Location', async () => {
    const res = await request(PROOF)
    assert.equal(res.headers.get('set-cookie'), null)
    assert.equal(res.headers.get('location'), null)
  })

  test('#5 sem nenhuma credencial (cookie/Authorization) -> 200', async () => {
    const res = await request(PROOF, { headers: {} })
    assertProof(res)
  })
})

describe('hash incorreto', () => {
  test('#6 hash totalmente diferente -> 404 vazio', async () => {
    assertEmpty404(await request('/nuntech-auth/hash-errado'))
  })

  test('#7 hash com 1 caractere alterado -> 404', async () => {
    assertEmpty404(await request(`/nuntech-auth/${HASH.slice(0, -1)}5`))
  })

  test('#8 hash truncado (prefixo) -> 404', async () => {
    assertEmpty404(await request(`/nuntech-auth/${HASH.slice(0, 32)}`))
  })

  test('#9 hash com 1 caractere a mais -> 404', async () => {
    assertEmpty404(await request(`/nuntech-auth/${HASH}0`))
  })

  test('#10 hash em maiúsculas -> 404', async () => {
    assertEmpty404(await request(`/nuntech-auth/${HASH.toUpperCase()}`))
  })

  test('#11a sem hash: /nuntech-auth/ -> 404 sem redirect', async () => {
    assertEmpty404(await request('/nuntech-auth/'))
  })

  test('#11b sem hash: /nuntech-auth -> 404', async () => {
    assertEmpty404(await request('/nuntech-auth'))
  })

  test('#12 hash com %20 no fim -> 404', async () => {
    assertEmpty404(await request(`${PROOF}%20`))
  })

  test('#13 hash correto com barra final -> 404, sem redirecionar', async () => {
    const res = await request(`${PROOF}/`)
    assertEmpty404(res)
    assert.equal(res.headers.get('location'), null)
  })

  test('#14 hash muito longo (>= 4 KB) -> 404 sem 500', async () => {
    assertEmpty404(await request(`/nuntech-auth/${'a'.repeat(4096)}`))
  })
})

describe('métodos', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    test(`#15 ${method} -> 404 vazio (não 405)`, async () => {
      assertEmpty404(await request(PROOF, { method }))
    })
  }

  test('#16 HEAD -> 404', async () => {
    assertEmpty404(await request(PROOF, { method: 'HEAD' }))
  })
})

describe('CORS', () => {
  test('#17 GET com Origin da Nuntech -> Allow-Origin correto e Vary: Origin', async () => {
    const res = await request(PROOF, { headers: { Origin: NUNTECH } })
    assertProof(res)
    assert.equal(res.headers.get('access-control-allow-origin'), NUNTECH)
    assert.match(res.headers.get('vary'), /\bOrigin\b/)
  })

  test('#18 GET com Origin da Nuntech -> sem Allow-Credentials', async () => {
    const res = await request(PROOF, { headers: { Origin: NUNTECH } })
    assert.equal(res.headers.get('access-control-allow-credentials'), null)
  })

  test('#19 GET com Origin estranha -> 200 sem Access-Control-*', async () => {
    const res = await request(PROOF, { headers: { Origin: 'https://evil.example' } })
    assertProof(res)
    assert.deepEqual(corsHeaderNames(res), [])
    assert.match(res.headers.get('vary'), /\bOrigin\b/)
  })

  test('#20 GET sem Origin -> 200 sem Access-Control-*', async () => {
    const res = await request(PROOF)
    assertProof(res)
    assert.deepEqual(corsHeaderNames(res), [])
    assert.match(res.headers.get('vary'), /\bOrigin\b/)
  })

  const badOrigins = {
    null: 'null',
    'http:// com o mesmo host': 'http://security.nuntech.dev.br',
    'subdomínio da Nuntech': 'https://a.security.nuntech.dev.br',
    'sufixo malicioso': 'https://security.nuntech.dev.br.evil.example',
    'prefixo malicioso': 'evil.examplehttps://security.nuntech.dev.br',
    'porta diferente': 'https://security.nuntech.dev.br:8443',
    'barra final': 'https://security.nuntech.dev.br/',
    maiúsculas: 'HTTPS://SECURITY.NUNTECH.DEV.BR',
  }
  for (const [name, origin] of Object.entries(badOrigins)) {
    test(`#21 origem recusada: ${name}`, async () => {
      const res = await request(PROOF, { headers: { Origin: origin } })
      assertProof(res)
      assert.deepEqual(corsHeaderNames(res), [])
    })
  }

  test('#22 Allow-Origin nunca é * (GET, OPTIONS e 404)', async () => {
    const responses = await Promise.all([
      request(PROOF, { headers: { Origin: NUNTECH } }),
      request(PROOF, { headers: { Origin: 'https://evil.example' } }),
      request(PROOF, { method: 'OPTIONS', headers: { Origin: NUNTECH, 'Access-Control-Request-Method': 'GET' } }),
      request('/nuntech-auth/x', { headers: { Origin: NUNTECH } }),
    ])
    for (const res of responses) assertNoWildcard(res)
  })

  test('#23 OPTIONS da Nuntech -> 204 vazio com CORS', async () => {
    const res = await request(PROOF, {
      method: 'OPTIONS',
      headers: { Origin: NUNTECH, 'Access-Control-Request-Method': 'GET' },
    })
    assert.equal(res.status, 204)
    assert.equal(res.body, '')
    assert.equal(res.headers.get('access-control-allow-origin'), NUNTECH)
    assert.match(res.headers.get('access-control-allow-methods'), /\bGET\b/)
    assert.match(res.headers.get('access-control-allow-methods'), /\bOPTIONS\b/)
    assert.match(res.headers.get('vary'), /\bOrigin\b/)
    assert.equal(res.headers.get('access-control-allow-credentials'), null)
    assertNoWildcard(res)
  })

  test('#24 OPTIONS com origem estranha -> 404 sem CORS', async () => {
    assertEmpty404(
      await request(PROOF, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' },
      }),
    )
  })

  test('#25 OPTIONS sem Origin -> 404 sem CORS', async () => {
    assertEmpty404(await request(PROOF, { method: 'OPTIONS' }))
  })

  test('#26 OPTIONS da Nuntech em hash errado -> 404 sem CORS', async () => {
    assertEmpty404(
      await request('/nuntech-auth/hash-errado', {
        method: 'OPTIONS',
        headers: { Origin: NUNTECH, 'Access-Control-Request-Method': 'GET' },
      }),
    )
  })
})

describe('integração com o resto da app', () => {
  test('#27 middleware global (barra final) ativo: rota continua 200 e /nuntech-auth/ não redireciona', async () => {
    const other = await request('/sobre/')
    assert.equal(other.status, 308, 'middleware está ativo')
    assertProof(await request(PROOF))
    const noHash = await request('/nuntech-auth/')
    assert.equal(noHash.status, 404)
  })

  test('#28 rotas vizinhas continuam iguais (/, /sobre, /projetos e redirect de /sobre/)', async () => {
    for (const path of ['/', '/sobre', '/projetos']) {
      const res = await request(path)
      assert.equal(res.status, 200, path)
      assert.match(res.headers.get('content-type'), /text\/html/)
    }
    const redirect = await request('/sobre/?a=1')
    assert.equal(redirect.status, 308)
    assert.equal(redirect.headers.get('location'), '/sobre?a=1')
    const missing = await request('/nao-existe')
    assert.equal(missing.status, 404)
  })

  test('#28b resto do site: Allow-Origin fixo na própria origem, nunca *', async () => {
    for (const path of ['/', '/sobre', '/projetos', '/nao-existe']) {
      const res = await request(path, { headers: { Origin: 'https://evil.example' } })
      assert.equal(res.headers.get('access-control-allow-origin'), 'https://geovanne-meloni.vercel.app', path)
    }
  })

  test('#29 hash não vaza em 404/204 e respostas 404 são idênticas', async () => {
    const notFounds = await Promise.all([
      request('/nuntech-auth/hash-errado'),
      request('/nuntech-auth'),
      request('/nuntech-auth/'),
      request(`${PROOF}/`),
      request(PROOF, { method: 'POST' }),
      request(PROOF, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }),
    ])
    const preflight = await request(PROOF, { method: 'OPTIONS', headers: { Origin: NUNTECH } })

    const snapshot = (res) => {
      const headers = Object.fromEntries([...res.headers].filter(([name]) => name !== 'date'))
      return { status: res.status, body: res.body, headers }
    }
    for (const res of notFounds) {
      assert.deepEqual(snapshot(res), snapshot(notFounds[0]))
    }
    for (const res of [...notFounds, preflight]) {
      assert.ok(!res.body.includes(HASH))
      for (const [, value] of res.headers) assert.ok(!value.includes(HASH))
    }
  })

  test('#30 hash não aparece nos logs (stdout/stderr/console) nos casos 1 e 6', async () => {
    const captured = []
    const originals = {
      stdout: process.stdout.write,
      stderr: process.stderr.write,
      log: console.log,
      error: console.error,
      warn: console.warn,
      info: console.info,
    }
    const record = (...args) => {
      captured.push(args.map(String).join(' '))
      return true
    }
    process.stdout.write = record
    process.stderr.write = record
    console.log = console.error = console.warn = console.info = record
    try {
      assertProof(await request(PROOF))
      assertEmpty404(await request('/nuntech-auth/hash-errado'))
    } finally {
      process.stdout.write = originals.stdout
      process.stderr.write = originals.stderr
      Object.assign(console, { log: originals.log, error: originals.error, warn: originals.warn, info: originals.info })
    }
    assert.ok(!captured.join('\n').includes(HASH))
  })
})
