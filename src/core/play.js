export const JINGLE = [
  [2,2,2], [2,2,2], [2,4,0,1], [2],
  [3,3,3,3], [3,2,2,2], [2,1,1,2], [1,4]
].flat();
export const NOTES = ['Do','Re','Mi','Fa','Sol'];
export const TOYS = ['蝴蝶结','拐杖糖','小铃铛','姜饼人'];
export const TOPS = ['五角金星','冰晶雪花','天使光环'];
export const LIGHTS = ['暖金','呼吸','随乐','霓虹'];
export const TRAIN = ['慢速巡游','鸣笛加速','星尘蒸汽'];
export const initialTree = () => ({
  top:0, lights:1, toy:0, count:0, placing:false, note:-1, ride:false, cab:false, train:0
});

export function giftBag() {
  const pick = options => options[Math.floor(Math.random()*options.length)];
  const gifts = [
    {kind:'fortune', title:'新年关键词', name:pick(['旷野 · 出发','灵感 · 创造','好奇 · 探索','勇气 · 初见'])},
    {kind:'badge', title:'限定徽章', name:pick(['北极星旅人','雪夜列车长','森林守灯人'])},
    {kind:'music', title:'隐藏八音盒', name:'松林夜行'}
  ];
  for (let i=2; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [gifts[i], gifts[j]] = [gifts[j], gifts[i]];
  }
  return gifts;
}
