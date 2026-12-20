import { EVENTS } from '../core/events.js';
import { JINGLE, LIGHTS, NOTES, TOPS, TOYS, TRAIN } from '../core/play.js';
import { keepsake } from './Keepsakes.js';

const icons = {toy:['bow','cane','bell','cookie'], top:['star','snow','wings']};

function choices(action, options, active) {
  return `<div class="tool-options">${options.map((label,i)=>`<button type="button"
    data-tool="${action}" data-value="${i}" aria-pressed="${i===active}">
    ${icons[action]?keepsake(icons[action][i]):'<span class="light-sample" aria-hidden="true"></span>'}${label}</button>`).join('')}</div>`;
}

export function renderWorkshop(el, state, bus) {
  const playing = state.note>=0;
  const expected = JINGLE[state.note];
  const focused = el.contains(document.activeElement) ? document.activeElement.dataset : null;
  el.innerHTML = `
    <div class="workshop">
      <div class="tool-heading"><h2>装扮冷杉</h2><span>${state.placing?`点树枝挂上${TOYS[state.toy]}`:`已挂 ${state.count} 枚 · 每 5 枚点亮流光`}</span></div>
      <div class="tool-line"><b>树顶</b>${choices('top',TOPS,state.top)}</div>
      <div class="tool-line"><b>彩灯</b>${choices('lights',LIGHTS,state.lights)}</div>
      ${choices('toy',TOYS,state.toy)}
      <div class="tool-options">
        <button data-tool="place" aria-pressed="${state.placing}">${state.placing?'取消选点':'选位置挂'}</button>
        <button data-tool="add" class="main-tool">挂到树上</button>
        <button data-tool="undo" ${state.count?'':'disabled'}>撤回</button>
      </div>
      <div class="music-desk">
        <div class="tool-heading"><strong>随光点奏</strong>
          <span aria-live="polite">${playing?`第 ${state.note+1} / ${JINGLE.length} 音 · ${NOTES[expected]}`:'《铃儿响叮当》'}</span>
          <button data-tool="guide">${playing?'结束':'开始 ♫'}</button>
        </div>
        <div class="chime-keys">${NOTES.map((n,i)=>`<button class="${i===expected?'is-lit':''}" data-tool="key" data-value="${i}">${n}</button>`).join('')}</div>
      </div>
      <div class="tool-options excursions">
        <button data-tool="train">${TRAIN[state.train]} ↻</button>
        <button data-tool="ride" aria-pressed="${state.ride}">${keepsake('train')}${state.ride?'下车':'坐小火车'}</button>
        <button data-tool="capture">${keepsake('camera')}定格纪念照</button>
      </div>
    </div>`;
  el.querySelectorAll('[data-tool]').forEach(button=>button.onclick=()=>{
    const {tool,value} = button.dataset;
    if (tool==='capture') bus.emit(EVENTS.CAPTURE);
    else bus.emit(EVENTS.WORKSHOP,{tool,value:Number(value)});
  });
  if (focused?.tool) {
    const option = focused.value ? `[data-value="${focused.value}"]` : '';
    el.querySelector(`[data-tool="${focused.tool}"]${option}`)?.focus({preventScroll:true});
  }
}
