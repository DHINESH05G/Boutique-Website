import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

const FONT = '"Manrope Variable", "Manrope", "Inter Variable", "Inter", "Segoe UI", sans-serif';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function toTexture(canvas, { repeat = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function drawSpacedText(ctx, text, centerX, y, spacing) {
  let total = 0;
  const widths = [];
  for (const ch of text) {
    const w = ctx.measureText(ch).width;
    widths.push(w);
    total += w + spacing;
  }
  total -= spacing;
  let x = centerX - total / 2;
  for (let i = 0; i < text.length; i += 1) {
    ctx.fillText(text[i], x, y);
    x += widths[i] + spacing;
  }
}

/* ---------------------------------------------- LAURAA signboard */
function drawSign(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H } = canvas;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#171614';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(201, 163, 92, 0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f7efe2';
  ctx.font = `700 112px ${FONT}`;
  drawSpacedText(ctx, 'LAURAA', W / 2, H * 0.43, 26);
  ctx.fillStyle = '#d19a6d';
  ctx.font = `600 23px ${FONT}`;
  drawSpacedText(ctx, 'WOMEN  ·  KIDS', W / 2, H * 0.78, 7);
}

/* ---------------------------------------------- warm lit shop interior */
function drawInterior(canvas, variant) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H } = canvas;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  if (variant === 0) {
    bg.addColorStop(0, '#fff0d2');
    bg.addColorStop(0.5, '#f5d09b');
    bg.addColorStop(1, '#d79c63');
  } else {
    bg.addColorStop(0, '#fff5e0');
    bg.addColorStop(0.5, '#f3d7a8');
    bg.addColorStop(1, '#dcab72');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // back wall arch panelling
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(W * 0.2, H * 0.78);
  ctx.lineTo(W * 0.2, H * 0.42);
  ctx.arc(W * 0.5, H * 0.42, W * 0.3, Math.PI, 0, false);
  ctx.lineTo(W * 0.8, H * 0.78);
  ctx.stroke();

  // pendant glow
  const glow = ctx.createRadialGradient(W / 2, H * 0.2, 8, W / 2, H * 0.2, W * 0.62);
  glow.addColorStop(0, 'rgba(255, 251, 238, 0.98)');
  glow.addColorStop(0.35, 'rgba(255, 240, 210, 0.45)');
  glow.addColorStop(1, 'rgba(255, 240, 210, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H * 0.75);

  // floor
  const floor = ctx.createLinearGradient(0, H * 0.8, 0, H);
  floor.addColorStop(0, 'rgba(150, 93, 52, 0.5)');
  floor.addColorStop(1, 'rgba(108, 62, 30, 0.7)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, H * 0.8, W, H * 0.2);

  // clothing rail
  ctx.strokeStyle = 'rgba(80, 54, 32, 0.8)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W * 0.08, H * 0.27);
  ctx.lineTo(W * 0.92, H * 0.27);
  ctx.stroke();

  // hanging garments
  const garments = variant === 0
    ? [
        { x: 0.2, w: 0.2, h: 0.46, c: '#b4552d' },
        { x: 0.38, w: 0.19, h: 0.52, c: '#f6ecda' },
        { x: 0.57, w: 0.2, h: 0.44, c: '#2f6b4f' },
        { x: 0.76, w: 0.19, h: 0.5, c: '#1d1c1a' },
      ]
    : [
        { x: 0.17, w: 0.16, h: 0.3, c: '#e0a13c' },
        { x: 0.33, w: 0.16, h: 0.34, c: '#4f8db8' },
        { x: 0.49, w: 0.15, h: 0.28, c: '#d96b7a' },
        { x: 0.65, w: 0.16, h: 0.33, c: '#2f6b4f' },
        { x: 0.81, w: 0.15, h: 0.3, c: '#f6ecda' },
      ];
  for (const g of garments) {
    const cx = W * g.x;
    const gw = W * g.w;
    const gh = H * g.h;
    const top = H * 0.29;
    ctx.strokeStyle = 'rgba(80, 54, 32, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, top - 14);
    ctx.lineTo(cx, top + 4);
    ctx.stroke();
    ctx.fillStyle = g.c;
    ctx.beginPath();
    ctx.moveTo(cx - gw * 0.2, top);
    ctx.lineTo(cx + gw * 0.2, top);
    ctx.lineTo(cx + gw * 0.52, top + gh * 0.2);
    ctx.lineTo(cx + gw * 0.36, top + gh * 0.31);
    ctx.lineTo(cx + gw * 0.32, top + gh * 0.6);
    ctx.lineTo(cx + gw * 0.48, top + gh);
    ctx.lineTo(cx - gw * 0.48, top + gh);
    ctx.lineTo(cx - gw * 0.32, top + gh * 0.6);
    ctx.lineTo(cx - gw * 0.36, top + gh * 0.31);
    ctx.lineTo(cx - gw * 0.52, top + gh * 0.2);
    ctx.closePath();
    ctx.fill();
  }

  if (variant === 1) {
    // plush teddy on the floor for the kids' window
    const bx = W * 0.78;
    const by = H * 0.83;
    const s = W * 0.11;
    ctx.fillStyle = '#a9744f';
    for (const [ox, oy, r] of [
      [-0.7, -1.25, 0.34], [0.7, -1.25, 0.34], [0, -0.7, 0.62],
      [-0.72, 0.1, 0.42], [0.72, 0.1, 0.42],
    ]) {
      ctx.beginPath();
      ctx.arc(bx + ox * s, by + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8c9a6';
    ctx.beginPath();
    ctx.arc(bx, by - 0.52 * s, 0.26 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a1e';
    ctx.beginPath();
    ctx.arc(bx - 0.2 * s, by - 0.78 * s, 0.06 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx + 0.2 * s, by - 0.78 * s, 0.06 * s, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // display plinth with folded stack + vase
    ctx.fillStyle = 'rgba(255, 248, 233, 0.85)';
    ctx.fillRect(W * 0.16, H * 0.68, W * 0.2, H * 0.2);
    ctx.fillStyle = '#e7d3b6';
    ctx.fillRect(W * 0.12, H * 0.64, W * 0.28, H * 0.05);
    ctx.fillStyle = '#2f6b4f';
    ctx.fillRect(W * 0.2, H * 0.735, W * 0.12, H * 0.035);
    ctx.fillStyle = '#b4552d';
    ctx.fillRect(W * 0.2, H * 0.77, W * 0.12, H * 0.035);

    const vx = W * 0.82;
    const vy = H * 0.72;
    ctx.fillStyle = '#2f6b4f';
    ctx.beginPath();
    ctx.ellipse(vx, vy, W * 0.06, H * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(vx - W * 0.022, vy - H * 0.085, W * 0.044, H * 0.05);
    ctx.strokeStyle = '#2f6b4f';
    ctx.lineWidth = 5;
    for (const dx of [-0.05, 0, 0.05]) {
      ctx.beginPath();
      ctx.moveTo(vx + W * dx * 0.4, vy - H * 0.08);
      ctx.quadraticCurveTo(vx + W * dx * 1.7, vy - H * 0.2, vx + W * dx * 1.3, vy - H * 0.27);
      ctx.stroke();
    }
  }

  // pendant lamp
  ctx.strokeStyle = 'rgba(70, 48, 28, 0.8)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 0);
  ctx.lineTo(W * 0.5, H * 0.11);
  ctx.stroke();
  ctx.fillStyle = '#1d1c1a';
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.12, W * 0.085, H * 0.045, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff2cf';
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.152, W * 0.04, 0, Math.PI * 2);
  ctx.fill();

  // edge shading inside the frame
  const edge = ctx.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, 'rgba(70, 40, 15, 0.4)');
  edge.addColorStop(0.14, 'rgba(70, 40, 15, 0)');
  edge.addColorStop(0.86, 'rgba(70, 40, 15, 0)');
  edge.addColorStop(1, 'rgba(70, 40, 15, 0.4)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);
}

/* ---------------------------------------------- clay arched door */
function drawDoor(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H } = canvas;
  const leaf = ctx.createLinearGradient(0, 0, W, 0);
  leaf.addColorStop(0, '#a84c26');
  leaf.addColorStop(0.5, '#c0603a');
  leaf.addColorStop(1, '#a84c26');
  ctx.fillStyle = leaf;
  ctx.fillRect(0, 0, W, H);

  const padX = W * 0.16;
  const top = H * 0.085;
  const bottom = H * 0.86;
  const r = (W - padX * 2) / 2;

  const glass = ctx.createLinearGradient(0, top, 0, bottom);
  glass.addColorStop(0, '#fff3d8');
  glass.addColorStop(0.45, '#f8d3a0');
  glass.addColorStop(1, '#cf915b');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(padX, bottom);
  ctx.lineTo(padX, top + r);
  ctx.arc(W / 2, top + r, r, Math.PI, 0, false);
  ctx.lineTo(W - padX, bottom);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.clip();
  const gl = ctx.createRadialGradient(W / 2, top + r, 4, W / 2, top + r, r * 1.4);
  gl.addColorStop(0, 'rgba(255, 252, 240, 0.95)');
  gl.addColorStop(1, 'rgba(255, 252, 240, 0)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, W, H);

  // dress form silhouette behind the glass
  ctx.fillStyle = 'rgba(180, 85, 45, 0.85)';
  const cx = W / 2;
  const sy = top + r + 26;
  ctx.beginPath();
  ctx.moveTo(cx - 22, sy);
  ctx.lineTo(cx + 22, sy);
  ctx.lineTo(cx + 58, sy + 60);
  ctx.lineTo(cx + 34, sy + 70);
  ctx.lineTo(cx + 62, sy + 230);
  ctx.lineTo(cx - 62, sy + 230);
  ctx.lineTo(cx - 34, sy + 70);
  ctx.lineTo(cx - 58, sy + 60);
  ctx.closePath();
  ctx.fill();

  // pendant lamp
  ctx.fillStyle = 'rgba(40, 30, 22, 0.8)';
  ctx.beginPath();
  ctx.arc(cx, top + 26, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 30, 22, 0.7)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(cx, top + 14);
  ctx.stroke();

  // glass reflections
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(W * 0.3, top + 100);
  ctx.lineTo(W * 0.3, bottom - 90);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(W * 0.39, top + 80);
  ctx.lineTo(W * 0.39, bottom - 150);
  ctx.stroke();
  ctx.restore();

  // frame around the glass
  ctx.strokeStyle = 'rgba(96, 42, 18, 0.7)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(padX, bottom);
  ctx.lineTo(padX, top + r);
  ctx.arc(W / 2, top + r, r, Math.PI, 0, false);
  ctx.lineTo(W - padX, bottom);
  ctx.stroke();

  // lower panel
  ctx.strokeStyle = 'rgba(96, 42, 18, 0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(W * 0.16, H * 0.89, W * 0.68, H * 0.055);
}

/* ---------------------------------------------- A-frame chalk sign */
function drawAframe(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H } = canvas;
  ctx.fillStyle = '#171614';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(247, 239, 226, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, W - 24, H - 24);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7efe2';
  ctx.font = `700 46px ${FONT}`;
  ctx.fillText('NEW', W / 2, H * 0.33);
  ctx.fillText('SEASON', W / 2, H * 0.46);
  ctx.fillStyle = '#d19a6d';
  ctx.fillRect(W / 2 - 24, H * 0.55, 48, 3);
  ctx.font = `600 19px ${FONT}`;
  drawSpacedText(ctx, 'LAURAA', W / 2, H * 0.68, 5);
  ctx.fillStyle = 'rgba(247, 239, 226, 0.65)';
  ctx.font = `500 17px ${FONT}`;
  drawSpacedText(ctx, 'WOMEN · KIDS', W / 2, H * 0.8, 2.5);
}

/* ---------------------------------------------- soft contact shadow */
function drawShadow(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H } = canvas;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(1, H / W);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.5);
  g.addColorStop(0, 'rgba(45, 30, 14, 0.5)');
  g.addColorStop(0.55, 'rgba(45, 30, 14, 0.2)');
  g.addColorStop(1, 'rgba(45, 30, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-W / 2, -W / 2, W, W);
  ctx.restore();
}

/**
 * Builds all canvas textures used by the 3D boutique and disposes them on unmount.
 */
export function useBoutiqueTextures() {
  const textures = useMemo(() => {
    const signCanvas = makeCanvas(1024, 230);
    drawSign(signCanvas);

    const interiorA = makeCanvas(512, 760);
    drawInterior(interiorA, 0);
    const interiorB = makeCanvas(512, 760);
    drawInterior(interiorB, 1);

    const door = makeCanvas(512, 900);
    drawDoor(door);

    const aframe = makeCanvas(256, 420);
    drawAframe(aframe);

    const shadow = makeCanvas(256, 256);
    drawShadow(shadow);

    return {
      signCanvas,
      sign: toTexture(signCanvas),
      windowWomen: toTexture(interiorA),
      windowKids: toTexture(interiorB),
      door: toTexture(door),
      aframe: toTexture(aframe),
      shadow: toTexture(shadow),
    };
  }, []);

  // Redraw the sign once the Manrope variable font has finished loading.
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (!alive) return;
      drawSign(textures.signCanvas);
      textures.sign.needsUpdate = true;
    };
    if (document.fonts?.load) {
      Promise.all([
        document.fonts.load('700 112px "Manrope Variable"'),
        document.fonts.load('600 23px "Manrope Variable"'),
      ])
        .then(() => document.fonts.ready)
        .then(refresh)
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [textures]);

  useEffect(
    () => () => {
      textures.sign.dispose();
      textures.windowWomen.dispose();
      textures.windowKids.dispose();
      textures.door.dispose();
      textures.aframe.dispose();
      textures.shadow.dispose();
    },
    [textures],
  );

  return textures;
}
