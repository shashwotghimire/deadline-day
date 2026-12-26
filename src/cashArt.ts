/** The look of the cash, shared by the game and the share card. */
import * as THREE from 'three'

export const CASH = new THREE.Color('#79c99a')
export const GOLD = new THREE.Color('#ffc83d')

/** Repeatable "random" number from -1 to 1. */
export const jitter = (i: number, salt: number) => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** An invented banknote in greys, so each bundle's colour can tint it. */
export function noteFace() {
  return canvasTexture(256, 118, (g) => {
    g.fillStyle = '#f4f4f4'
    g.fillRect(0, 0, 256, 118)
    g.strokeStyle = '#8d8d8d'
    g.lineWidth = 5
    g.strokeRect(9, 9, 238, 100)
    g.lineWidth = 1.5
    for (let r = 14; r < 46; r += 6) {
      g.beginPath()
      g.arc(62, 59, r, 0, Math.PI * 2)
      g.stroke()
    }
    g.fillStyle = '#777'
    g.font = '700 44px "Barlow Condensed", "Arial Narrow", sans-serif'
    g.textAlign = 'center'
    g.fillText('DD', 200, 74)
  })
}

export function bundleMaterials() {
  const top = canvasTexture(256, 118, (g) => {
    g.drawImage(noteFace().image as HTMLCanvasElement, 0, 0)
    g.fillStyle = '#fff'
    g.fillRect(112, 0, 34, 118)
    g.strokeStyle = '#777'
    g.lineWidth = 2
    g.strokeRect(112, -4, 34, 126)
  })
  const side = canvasTexture(128, 32, (g) => {
    for (let y = 0; y < 32; y++) {
      g.fillStyle = y % 4 < 1 || y > 29 ? '#8f8f8f' : y % 4 < 3 ? '#e4e4e4' : '#c4c4c4'
      g.fillRect(0, y, 128, 1)
    }
    g.fillStyle = '#fff'
    g.fillRect(56, 0, 17, 32)
  })
  const end = canvasTexture(64, 32, (g) => {
    for (let y = 0; y < 32; y++) {
      g.fillStyle = y % 4 < 1 || y > 29 ? '#8f8f8f' : '#dadada'
      g.fillRect(0, y, 64, 1)
    }
  })
  const [t, s, e] = [top, side, end].map((map) => new THREE.MeshLambertMaterial({ map }))
  return [e, e, t, t, s, s]
}

export function floorShadow() {
  return canvasTexture(128, 128, (g) => {
    const fade = g.createRadialGradient(64, 64, 14, 64, 64, 62)
    fade.addColorStop(0, 'rgba(0,0,0,.55)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 128, 128)
  })
}
