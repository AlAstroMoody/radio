// WebGL-рендер снежного фона (Shadertoy) для декоративного фона.
// Рисует снегопад в непрозрачный канвас, меняет палитру под тему,
// уважает prefers-reduced-motion и останавливается при скрытой вкладке.

import type { Ref } from 'vue'

import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import fragmentShaderSource from './snow/snow.frag.glsl?raw'
import vertexShaderSource from './snow/snow.vert.glsl?raw'

export interface SnowShaderOptions {
  /** Ограничение FPS, чтобы не жечь батарею на телефоне. */
  fps?: number
  /** Тёмная тема: переключает палитру фона и снежинок. */
  isDark?: Ref<boolean>
  /** Масштаб рендера относительно CSS-размера (0.5–1). */
  resolutionScale?: number
}

interface UseSnowShaderReturn {
  /** Фактический FPS отрисовки (для отладочного оверлея). */
  fps: Readonly<Ref<number>>
  isReady: Readonly<Ref<boolean>>
}

const QUAD_VERTICES = new Float32Array([
  -1,
  -1,
  1,
  -1,
  -1,
  1,
  -1,
  1,
  1,
  -1,
  1,
  1,
])

export function useSnowShader(
  canvas: Ref<HTMLCanvasElement | null>,
  options: SnowShaderOptions = {},
): UseSnowShaderReturn {
  const isReady = ref(false)
  const fps = ref(0)

  const resolutionScale = Math.min(1, Math.max(0.5, options.resolutionScale ?? 0.85))
  const frameInterval = 1000 / Math.min(60, Math.max(1, options.fps ?? 30))

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  let gl: null | WebGLRenderingContext = null
  let program: null | WebGLProgram = null
  let positionBuffer: null | WebGLBuffer = null
  let uTime: null | WebGLUniformLocation = null
  let uResolution: null | WebGLUniformLocation = null
  let uDark: null | WebGLUniformLocation = null

  let rafId = 0
  let startedAt = 0
  let accumulated = 0
  let lastFrameAt = 0
  let fpsFrameCount = 0
  let fpsWindowStartedAt = 0
  let isRunning = false
  let resizeObserver: null | ResizeObserver = null
  let stopThemeWatch: (() => void) | null = null

  const isDarkTheme = (): boolean => options.isDark?.value ?? true

  function resizeCanvas(): boolean {
    const element = canvas.value
    if (!element || !gl)
      return false

    const width = Math.max(1, Math.round(element.clientWidth * resolutionScale))
    const height = Math.max(1, Math.round(element.clientHeight * resolutionScale))

    if (element.width === width && element.height === height)
      return false

    element.width = width
    element.height = height
    gl.viewport(0, 0, width, height)

    return true
  }

  function draw(time: number): void {
    const element = canvas.value
    if (!gl || !program || !element)
      return

    gl.useProgram(program)
    gl.uniform1f(uTime, time)
    gl.uniform2f(uResolution, element.width, element.height)
    gl.uniform1f(uDark, isDarkTheme() ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, QUAD_VERTICES.length / 2)
  }

  function frame(now: number): void {
    rafId = requestAnimationFrame(frame)

    // Допуск 1 мс компенсирует дрожание timestamp'ов rAF: без него
    // на 60 Гц кадр 33.33 мс иногда не проходит порог и FPS падает к 20.
    if (now - lastFrameAt < frameInterval - 1)
      return

    lastFrameAt = now
    draw(accumulated + (now - startedAt) / 1000)

    if (fpsWindowStartedAt === 0)
      fpsWindowStartedAt = now

    fpsFrameCount += 1
    const fpsWindow = now - fpsWindowStartedAt
    if (fpsWindow >= 500) {
      fps.value = Math.round((fpsFrameCount * 1000) / fpsWindow)
      fpsFrameCount = 0
      fpsWindowStartedAt = now
    }
  }

  function start(): void {
    if (isRunning || !isReady.value || reduceMotion.matches)
      return

    isRunning = true
    startedAt = performance.now()
    lastFrameAt = 0
    fpsFrameCount = 0
    fpsWindowStartedAt = 0
    fps.value = 0
    rafId = requestAnimationFrame(frame)
  }

  function stop(): void {
    if (!isRunning)
      return

    accumulated += (performance.now() - startedAt) / 1000
    isRunning = false
    fps.value = 0

    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  function cleanupGl(): void {
    if (!gl)
      return

    if (positionBuffer)
      gl.deleteBuffer(positionBuffer)
    if (program)
      gl.deleteProgram(program)

    positionBuffer = null
    program = null
    gl = null
  }

  function setup(): boolean {
    const element = canvas.value
    if (!element)
      return false

    const context = element.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: 'low-power',
      premultipliedAlpha: true,
      stencil: false,
    })

    if (!context) {
      console.warn('[snow] WebGL is not supported')
      return false
    }

    gl = context
    program = createProgram(context)

    if (!program)
      return false

    positionBuffer = context.createBuffer()
    if (!positionBuffer)
      return false

    context.bindBuffer(context.ARRAY_BUFFER, positionBuffer)
    context.bufferData(context.ARRAY_BUFFER, QUAD_VERTICES, context.STATIC_DRAW)
    context.enableVertexAttribArray(0)
    context.vertexAttribPointer(0, 2, context.FLOAT, false, 0, 0)

    uTime = context.getUniformLocation(program, 'uTime')
    uResolution = context.getUniformLocation(program, 'uResolution')
    uDark = context.getUniformLocation(program, 'uDark')

    resizeCanvas()

    return true
  }

  function handleVisibilityChange(): void {
    if (document.hidden)
      stop()
    else
      start()
  }

  function handleMotionPreferenceChange(): void {
    if (reduceMotion.matches) {
      stop()
      draw(6)
    }
    else {
      start()
    }
  }

  function handleContextLost(event: Event): void {
    event.preventDefault()
    stop()
    isReady.value = false
    cleanupGl()
  }

  function handleContextRestored(): void {
    if (!setup())
      return

    isReady.value = true
    draw(accumulated)
    start()
  }

  onMounted(() => {
    const element = canvas.value
    if (!element || !setup()) {
      cleanupGl()
      return
    }

    isReady.value = true

    resizeObserver = new ResizeObserver(() => {
      if (resizeCanvas() && !isRunning)
        draw(accumulated)
    })
    resizeObserver.observe(element)

    document.addEventListener('visibilitychange', handleVisibilityChange)
    element.addEventListener('webglcontextlost', handleContextLost)
    element.addEventListener('webglcontextrestored', handleContextRestored)
    reduceMotion.addEventListener('change', handleMotionPreferenceChange)

    if (options.isDark) {
      stopThemeWatch = watch(options.isDark, () => {
        if (!isRunning)
          draw(accumulated)
      })
    }

    if (reduceMotion.matches)
      draw(6)
    else
      start()
  })

  onBeforeUnmount(() => {
    stop()
    stopThemeWatch?.()
    stopThemeWatch = null
    resizeObserver?.disconnect()
    resizeObserver = null

    const element = canvas.value
    if (element) {
      element.removeEventListener('webglcontextlost', handleContextLost)
      element.removeEventListener('webglcontextrestored', handleContextRestored)
    }

    document.removeEventListener('visibilitychange', handleVisibilityChange)
    reduceMotion.removeEventListener('change', handleMotionPreferenceChange)

    cleanupGl()
    isReady.value = false
  })

  return { fps, isReady }
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): null | WebGLShader {
  const shader = gl.createShader(type)
  if (!shader)
    return null

  gl.shaderSource(shader, source)
  gl.compileShader(shader)

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[snow] shader compile error:', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }

  return shader
}

function createProgram(gl: WebGLRenderingContext): null | WebGLProgram {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexShaderSource)
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource)

  if (!vertexShader || !fragmentShader) {
    if (vertexShader)
      gl.deleteShader(vertexShader)
    if (fragmentShader)
      gl.deleteShader(fragmentShader)
    return null
  }

  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vertexShader)
    gl.deleteShader(fragmentShader)
    return null
  }

  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.bindAttribLocation(program, 0, 'aPosition')
  gl.linkProgram(program)

  gl.deleteShader(vertexShader)
  gl.deleteShader(fragmentShader)

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[snow] program link error:', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return null
  }

  return program
}
