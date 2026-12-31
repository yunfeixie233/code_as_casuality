// The global state as the classic board: grey T, blue pusher, green target.
import { T, HERO, FIELD } from "./rules.js";

function trace(ctx, pose, scale) {
  ctx.save();
  ctx.translate(pose.x * scale, pose.y * scale);
  ctx.rotate(pose.a);
  ctx.beginPath();
  for (const [x, y] of T.outline) ctx.lineTo(x * scale, y * scale);
  ctx.closePath();
  ctx.restore();
}

export function drawMap(canvas, state, cam) {
  const ratio = Math.min(devicePixelRatio || 1, 2), size = Math.round(canvas.clientWidth * ratio);
  if (!size) return;
  if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"), scale = size / (2 * FIELD + 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);

  ctx.beginPath();
  ctx.arc(0, 0, FIELD * scale, 0, 2 * Math.PI);
  ctx.strokeStyle = "#d2d2d7";
  ctx.lineWidth = ratio;
  ctx.stroke();

  trace(ctx, state.goal, scale);
  ctx.fillStyle = state.reached ? "#4cd27a" : "#90ee90";
  ctx.fill();

  trace(ctx, state.block, scale);
  ctx.fillStyle = "#778899";
  ctx.fill();

  // Where the camera looks: part of the state a renderer needs.
  const hx = state.hero.x * scale, hy = state.hero.y * scale, aim = Math.atan2(Math.cos(cam.yaw), Math.sin(cam.yaw));
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.arc(hx, hy, 7 * scale, aim - 0.42, aim + 0.42);
  ctx.closePath();
  ctx.fillStyle = "rgba(65,105,225,.13)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(hx, hy, Math.max(HERO.r * scale, 3.5 * ratio), 0, 2 * Math.PI);
  ctx.fillStyle = "#4169e1";
  ctx.fill();
}
