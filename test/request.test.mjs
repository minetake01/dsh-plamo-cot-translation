/**
 * Failure handling of one model request. These are the requirements that keep a
 * broken or absent server from silently degrading: every outcome is classified,
 * and nothing falls back to another provider.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

const { probePlamo, requestTranslation } = await import('../test-build/logic.js')

/** Behaviour the fake OpenAI-compatible server should exhibit for the next request. */
let mode = 'ok'
let server
let endpoint

const config = (overrides = {}) => ({
  plamoEndpoint: endpoint,
  plamoModel: 'plamo-3-translate',
  plamoTimeoutMs: 5000,
  plamoMaxOutputTokens: 256,
  plamoAddSpecialTokens: true,
  maxResponseBytes: 1024 * 1024,
  ...overrides,
})

before(async () => {
  server = createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/v1/models') {
      const ids = mode === 'missing-model' ? ['other-model'] : ['plamo-3-translate']
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ data: ids.map(id => ({ id })) }))
      return
    }
    if (request.method === 'POST' && request.url === '/v1/completions') {
      request.resume()
      request.on('end', () => {
        if (mode === 'http-error') {
          response.writeHead(503)
          response.end('busy')
          return
        }
        const body = mode === 'empty'
          ? { choices: [{ text: '', finish_reason: 'stop' }] }
          : mode === 'length'
            ? { choices: [{ text: 'partial', finish_reason: 'length' }] }
            : mode === 'terminator'
              ? { choices: [{ text: '訳文<|plamo:tag|>', finish_reason: 'stop' }] }
              : { choices: [{ text: '訳文', finish_reason: 'stop' }] }
        response.writeHead(200, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify(body))
      })
      return
    }
    response.writeHead(404)
    response.end()
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  endpoint = `http://127.0.0.1:${server.address().port}/v1`
})

after(async () => { await new Promise(resolve => server.close(resolve)) })

const signal = () => AbortSignal.timeout(5000)

test('request: a successful completion is returned without its terminator', async () => {
  mode = 'terminator'
  assert.equal(await requestTranslation(config(), 'prompt', signal()), '訳文')
})

test('request: an empty completion fails as an invalid response', async () => {
  mode = 'empty'
  await assert.rejects(requestTranslation(config(), 'prompt', signal()),
    (error) => error.code === 'TRANSLATION_INVALID_RESPONSE')
})

test('request: hitting the output-token limit fails as a response limit', async () => {
  mode = 'length'
  await assert.rejects(requestTranslation(config(), 'prompt', signal()),
    (error) => error.code === 'TRANSLATION_RESPONSE_LIMIT')
})

test('request: a non-2xx status fails as an HTTP error', async () => {
  mode = 'http-error'
  await assert.rejects(requestTranslation(config(), 'prompt', signal()),
    (error) => error.code === 'TRANSLATION_HTTP_ERROR')
})

test('request: an oversized body fails as a response limit', async () => {
  mode = 'ok'
  await assert.rejects(requestTranslation(config({ maxResponseBytes: 8 }), 'prompt', signal()),
    (error) => error.code === 'TRANSLATION_RESPONSE_LIMIT')
})

test('request: an unreachable server fails as unavailable, never as a fallback', async () => {
  const dead = config({ plamoEndpoint: 'http://127.0.0.1:1/v1' })
  await assert.rejects(requestTranslation(dead, 'prompt', signal()),
    (error) => error.code === 'TRANSLATION_UNAVAILABLE')
})

test('probe: true only when the served model matches', async () => {
  mode = 'ok'
  assert.equal(await probePlamo(config(), signal()), true)
  mode = 'missing-model'
  assert.equal(await probePlamo(config(), signal()), false)
})

test('probe: an unreachable server is simply unavailable', async () => {
  assert.equal(await probePlamo(config({ plamoEndpoint: 'http://127.0.0.1:1/v1' }), signal()), false)
})
