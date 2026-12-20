import { execFileSync } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';

// Extract piano attacks once. Reading the score by audio.currentTime also works
// from file://, where routing a local MP3 through MediaElementSource can mute it.
const dir = 'assets/audio';
const alphabet = '0123456789abcdef';
const scores = {};
for (const file of await readdir(dir)) {
  if (!file.endsWith('.mp3')) continue;
  const pcm = execFileSync('ffmpeg', ['-loglevel','error','-i',`${dir}/${file}`,
    '-ac','1','-ar','8000','-f','s16le','-'], {maxBuffer:32*1024*1024});
  const energy = [];
  for (let i=0;i+800<=pcm.length;i+=800) {
    let sum = 0;
    for (let j=i;j<i+800;j+=2) sum += pcm.readInt16LE(j)**2;
    energy.push(Math.sqrt(sum/400));
  }
  const peak = [...energy].sort((a,b)=>b-a)[Math.floor(energy.length*.03)] || 1;
  let pulse = 0, background = 0;
  scores[`./${dir}/${file}`] = energy.map(sample=>{
    const volume = sample / peak;
    pulse = Math.max(pulse*.74, volume*.25 + (volume-background)*1.75);
    background += (volume-background)*.28;
    return alphabet[Math.min(15, Math.round(pulse*15))];
  }).join('');
}
await writeFile('src/media/pianoScores.json',JSON.stringify(scores,null,2)+'\n');
