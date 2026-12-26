// A pretend OBS: its WebSocket server (protocol 5) over a small model of scenes and inputs, for the unit tests and the
// desktop check. Like the real one (33.0.3) it is not ready at first, keeps settings it doesn't know, shares one name
// space between scenes and inputs, finds a new window only after it has looked again, and would crash if its application
// list were asked for.
const { createHash } = require('node:crypto'), { WebSocketServer } = require('ws')
const hash = (text) => createHash('sha256').update(text).digest('base64')

exports.fakeObs = async function fakeObs({ password = 'pass', platform = 'darwin', port = 0, desktopAudio = false, kinds, notReady = 0, streamKey = true } = {}) {
  const obs = {
    port: 0, asked: [], identified: 0, scenes: new Map([['Mine', []]]), scene: 'Mine', live: false, crashed: false,
    inputs: new Map(desktopAudio ? [['Desktop Audio', { kind: 'wasapi_output_capture', settings: {}, muted: false }]] : []),
    event(eventType, eventData = {}) { for (const c of clients) c.send(JSON.stringify({ op: 5, d: { eventType, eventIntent: 1, eventData } })) },
    switchTo(sceneName) { obs.scene = sceneName; obs.event('CurrentProgramSceneChanged', { sceneName }) },
    stream(state) { obs.live = state === 'STARTED' || (obs.live && state !== 'STOPPED'); obs.event('StreamStateChanged', { outputActive: obs.live, outputState: 'OBS_WEBSOCKET_OUTPUT_' + state }) },
    names: (type) => obs.asked.filter((a) => a[0] === type),
    close: () => new Promise((done) => { for (const c of server.clients) c.terminate(); server.close(() => done()) }),
  }
  const clients = new Set(), available = kinds ?? (platform === 'darwin' ? ['screen_capture', 'sck_audio_capture', 'window_capture'] : ['window_capture', 'wasapi_process_output_capture', 'wasapi_output_capture'])
  let item = 0, loading = notReady
  const no = (code) => { throw Object.assign(new Error(String(code)), { code }) }
  const input = (name) => obs.inputs.get(name) ?? no(600), scene = (name) => obs.scenes.get(name) ?? no(600), free = (name) => { if (obs.inputs.has(name) || obs.scenes.has(name)) no(601) }
  const answers = {
    GetVersion: () => ({ obsVersion: '33.0.3', obsWebSocketVersion: '5.7.6', platform: platform === 'darwin' ? 'macos' : 'windows' }),
    GetSceneList: () => ({ currentProgramSceneName: obs.scene, scenes: [...obs.scenes.keys()].reverse().map((sceneName, sceneIndex) => ({ sceneName, sceneIndex })) }),
    GetInputKindList: () => ({ inputKinds: available }),
    GetInputList: ({ inputKind }) => ({ inputs: [...obs.inputs].filter(([, i]) => !inputKind || i.kind === inputKind).map(([inputName, i]) => ({ inputName, inputKind: i.kind })) }),
    GetInputSettings: ({ inputName }) => ({ inputSettings: input(inputName).settings, inputKind: input(inputName).kind }),
    SetInputSettings: ({ inputName, inputSettings }) => {
      const one = input(inputName)
      Object.assign(one.settings, inputSettings); one.shown = one.looked ? one.settings.window : 'not found'; one.looked = false  // macOS's: only a window it has looked for
    },
    GetInputVolume: ({ inputName }) => { input(inputName); return { inputVolumeMul: 1 } },
    GetInputMute: ({ inputName }) => ({ inputMuted: input(inputName).muted }),
    GetSpecialInputs: () => ({ desktop1: desktopAudio ? 'Desktop Audio' : null, desktop2: null, mic1: null }),
    GetSceneItemList: ({ sceneName }) => ({ sceneItems: scene(sceneName) }),
    GetSceneItemId: ({ sceneName, sourceName }) => ({ sceneItemId: scene(sceneName).find((i) => i.sourceName === sourceName)?.sceneItemId ?? no(600) }),
    CreateScene: ({ sceneName }) => { free(sceneName); obs.scenes.set(sceneName, []); obs.event('SceneListChanged'); return { sceneUuid: 'u' } },
    CreateInput: ({ sceneName, inputName, inputKind, inputSettings }) => {
      if (!available.includes(inputKind)) no(605)
      free(inputName); obs.inputs.set(inputName, { kind: inputKind, settings: { ...inputSettings }, muted: false })
      scene(sceneName).push({ sourceName: inputName, sceneItemId: ++item }); return { sceneItemId: item }
    },
    CreateSceneItem: ({ sceneName, sourceName }) => { scene(sceneName).push({ sourceName, sceneItemId: ++item }); return { sceneItemId: item } },
    SetSceneItemTransform: ({ sceneName, sceneItemId, sceneItemTransform }) => { (scene(sceneName).find((i) => i.sceneItemId === sceneItemId) ?? no(600)).transform = sceneItemTransform },
    GetVideoSettings: () => ({ baseWidth: 1280, baseHeight: 720 }),
    SetCurrentProgramScene: ({ sceneName }) => { scene(sceneName); obs.switchTo(sceneName) },
    GetStreamStatus: () => ({ outputActive: obs.live, outputReconnecting: false, outputDuration: obs.live ? 3_723_000 : 0, outputSkippedFrames: obs.live ? 20 : 0, outputTotalFrames: obs.live ? 1000 : 0 }),
    StartStream: () => { if (streamKey) { obs.stream('STARTING'); setTimeout(() => obs.stream('STARTED'), 30) } },
    StopStream: () => { obs.stream('STOPPING'); setTimeout(() => obs.stream('STOPPED'), 30) },
    GetInputPropertiesListPropertyItems: ({ inputName, propertyName }) => {
      if (propertyName === 'type') { input(inputName).looked = true; return { propertyItems: [0, 1, 2].map((itemValue) => ({ itemName: 'kind', itemValue, itemEnabled: true })) } }
      obs.crashed = true; for (const c of clients) c.terminate(); no(0) },
  }
  const server = new WebSocketServer({ host: '127.0.0.1', port })
  server.on('connection', (socket) => {
    const challenge = 'c' + Math.random(), salt = 's' + Math.random()
    socket.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.7.6', rpcVersion: 1, ...(password ? { authentication: { challenge, salt } } : {}) } }))
    socket.on('close', () => clients.delete(socket))
    socket.on('message', (raw) => {
      const { op, d } = JSON.parse(String(raw))
      if (op === 1) {
        if (password && d.authentication !== hash(hash(password + salt) + challenge)) { socket.close(4009); return }
        obs.identified++; clients.add(socket); socket.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } })); return
      }
      const { requestType, requestId, requestData = {} } = d
      let requestStatus = { result: true, code: 100 }, responseData
      if (loading > 0) { loading--; requestStatus = { result: false, code: 207 } } else {
        obs.asked.push([requestType, requestData])
        try { responseData = answers[requestType] ? answers[requestType](requestData) : no(204) } catch (error) { if (typeof error.code !== 'number') throw error; requestStatus = { result: false, code: error.code } }
      }
      socket.send(JSON.stringify({ op: 7, d: { requestType, requestId, requestStatus, responseData } }))
    })
  })
  await new Promise((done) => server.once('listening', done)); obs.port = server.address().port
  return obs
}
