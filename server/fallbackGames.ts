import { v4 as uuidv4 } from "uuid";
import type { StoredGame } from "./gameStore.js";

function wrapGame(title: string, bodyContent: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: #0f172a; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: 'Segoe UI', system-ui, sans-serif; color: #e2e8f0; overflow: hidden; }
#header { position: fixed; top: 0; left: 0; right: 0; padding: 12px 24px; background: linear-gradient(135deg, #1e293b, #334155); display: flex; justify-content: space-between; align-items: center; z-index: 100; border-bottom: 1px solid #475569; }
#header h1 { font-size: 18px; background: linear-gradient(135deg, #38bdf8, #818cf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
#score { font-size: 18px; font-weight: bold; color: #fbbf24; }
canvas { border-radius: 12px; box-shadow: 0 0 40px rgba(56, 189, 248, 0.15); margin-top: 60px; }
#overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.92); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 200; backdrop-filter: blur(8px); }
#overlay h2 { font-size: 36px; margin-bottom: 16px; background: linear-gradient(135deg, #38bdf8, #a78bfa); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
#overlay p { font-size: 16px; color: #94a3b8; margin-bottom: 8px; max-width: 400px; text-align: center; line-height: 1.6; }
#overlay .start-btn { margin-top: 24px; padding: 14px 48px; font-size: 18px; background: linear-gradient(135deg, #3b82f6, #8b5cf6); border: none; color: white; border-radius: 12px; cursor: pointer; font-weight: 600; transition: transform 0.2s, box-shadow 0.2s; }
#overlay .start-btn:hover { transform: scale(1.05); box-shadow: 0 0 30px rgba(99,102,241,0.4); }
#final-score { font-size: 24px; color: #fbbf24; font-weight: bold; margin: 8px 0; }
</style>
</head>
<body>
<div id="header"><h1>${title}</h1><div id="score">Score: 0</div></div>
${bodyContent}
</body>
</html>`;
}

const gameTemplates: Record<
  string,
  (title: string) => string
> = {
  snake: (title: string) =>
    wrapGame(
      title,
      `<canvas id="c" width="600" height="600"></canvas>
<div id="overlay"><h2>${title}</h2><p>Use arrow keys to control the snake. Eat food to grow. Don't hit the walls or yourself!</p><button class="start-btn" onclick="startGame()">Play</button></div>
<script>
const canvas=document.getElementById('c'),ctx=canvas.getContext('2d'),overlay=document.getElementById('overlay'),scoreEl=document.getElementById('score');
const GRID=20,CELL=canvas.width/GRID;
let snake,dir,food,score,running,speed,gameLoop;
function init(){snake=[{x:10,y:10}];dir={x:1,y:0};score=0;speed=120;placeFood();scoreEl.textContent='Score: 0';}
function placeFood(){food={x:Math.floor(Math.random()*GRID),y:Math.floor(Math.random()*GRID)};}
function startGame(){init();overlay.style.display='none';running=true;if(gameLoop)clearInterval(gameLoop);gameLoop=setInterval(update,speed);}
function update(){if(!running)return;const head={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
if(head.x<0||head.x>=GRID||head.y<0||head.y>=GRID||snake.some(s=>s.x===head.x&&s.y===head.y)){gameOver();return;}
snake.unshift(head);
if(head.x===food.x&&head.y===food.y){score+=10;scoreEl.textContent='Score: '+score;placeFood();if(speed>50){speed-=3;clearInterval(gameLoop);gameLoop=setInterval(update,speed);}}
else snake.pop();draw();}
function draw(){ctx.fillStyle='#0f172a';ctx.fillRect(0,0,canvas.width,canvas.height);
ctx.strokeStyle='#1e293b';for(let i=0;i<GRID;i++)for(let j=0;j<GRID;j++){ctx.strokeRect(i*CELL,j*CELL,CELL,CELL);}
snake.forEach((s,i)=>{const g=ctx.createLinearGradient(s.x*CELL,s.y*CELL,(s.x+1)*CELL,(s.y+1)*CELL);g.addColorStop(0,i===0?'#38bdf8':'#22d3ee');g.addColorStop(1,i===0?'#818cf8':'#06b6d4');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(s.x*CELL+1,s.y*CELL+1,CELL-2,CELL-2,4);ctx.fill();});
ctx.fillStyle='#f43f5e';ctx.shadowBlur=15;ctx.shadowColor='#f43f5e';ctx.beginPath();ctx.arc(food.x*CELL+CELL/2,food.y*CELL+CELL/2,CELL/2-2,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
function gameOver(){running=false;clearInterval(gameLoop);overlay.innerHTML='<h2>Game Over</h2><div id="final-score">Score: '+score+'</div><p>Nice try! Can you beat your score?</p><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
document.addEventListener('keydown',e=>{const k=e.key;if(k==='ArrowUp'&&dir.y!==1)dir={x:0,y:-1};else if(k==='ArrowDown'&&dir.y!==-1)dir={x:0,y:1};else if(k==='ArrowLeft'&&dir.x!==1)dir={x:-1,y:0};else if(k==='ArrowRight'&&dir.x!==-1)dir={x:1,y:0};});
init();draw();
</script>`
    ),

  space: (title: string) =>
    wrapGame(
      title,
      `<canvas id="c" width="600" height="700"></canvas>
<div id="overlay"><h2>${title}</h2><p>Use left/right arrows to move. Press Space to shoot. Destroy all the enemies!</p><button class="start-btn" onclick="startGame()">Play</button></div>
<script>
const canvas=document.getElementById('c'),ctx=canvas.getContext('2d'),overlay=document.getElementById('overlay'),scoreEl=document.getElementById('score');
const W=canvas.width,H=canvas.height;
let player,bullets,enemies,particles,score,running,animId,spawnTimer,difficulty;
class Particle{constructor(x,y,c){this.x=x;this.y=y;this.vx=(Math.random()-0.5)*4;this.vy=(Math.random()-0.5)*4;this.life=30;this.color=c;}update(){this.x+=this.vx;this.y+=this.vy;this.life--;}draw(){ctx.globalAlpha=this.life/30;ctx.fillStyle=this.color;ctx.fillRect(this.x-2,this.y-2,4,4);ctx.globalAlpha=1;}}
function init(){player={x:W/2,y:H-60,w:40,h:30,speed:6,left:false,right:false,shoot:false,cooldown:0};bullets=[];enemies=[];particles=[];score=0;spawnTimer=0;difficulty=1;scoreEl.textContent='Score: 0';}
function startGame(){init();overlay.style.display='none';running=true;if(animId)cancelAnimationFrame(animId);loop();}
function spawnEnemy(){const w=30+Math.random()*20,x=Math.random()*(W-w);enemies.push({x,y:-40,w,h:w*0.7,speed:1+Math.random()*difficulty,hp:1});}
function loop(){if(!running)return;animId=requestAnimationFrame(loop);update();draw();}
function update(){if(player.left)player.x=Math.max(0,player.x-player.speed);if(player.right)player.x=Math.min(W-player.w,player.x+player.speed);
if(player.shoot&&player.cooldown<=0){bullets.push({x:player.x+player.w/2-2,y:player.y,w:4,h:12});player.cooldown=12;}player.cooldown--;
bullets.forEach(b=>b.y-=8);bullets=bullets.filter(b=>b.y>-20);
spawnTimer++;if(spawnTimer>60/difficulty){spawnEnemy();spawnTimer=0;}
enemies.forEach(e=>e.y+=e.speed);
bullets.forEach(b=>{enemies.forEach(e=>{if(b.x<e.x+e.w&&b.x+b.w>e.x&&b.y<e.y+e.h&&b.y+b.h>e.y){e.hp--;b.y=-100;if(e.hp<=0){score+=10;scoreEl.textContent='Score: '+score;for(let i=0;i<8;i++)particles.push(new Particle(e.x+e.w/2,e.y+e.h/2,['#f43f5e','#fbbf24','#38bdf8'][Math.floor(Math.random()*3)]));e.y=H+100;difficulty=1+score/100;}}});});
enemies=enemies.filter(e=>e.y<H+50&&e.hp>0);
enemies.forEach(e=>{if(e.x<player.x+player.w&&e.x+e.w>player.x&&e.y<player.y+player.h&&e.y+e.h>player.y)gameOver();});
if(enemies.some(e=>e.y>H-10))gameOver();
particles.forEach(p=>p.update());particles=particles.filter(p=>p.life>0);}
function draw(){ctx.fillStyle='#0f172a';ctx.fillRect(0,0,W,H);
for(let i=0;i<50;i++){ctx.fillStyle='rgba(255,255,255,'+(0.3+Math.random()*0.5)+')';ctx.fillRect(Math.random()*W,Math.random()*H,1,1);}
const pg=ctx.createLinearGradient(player.x,player.y,player.x+player.w,player.y+player.h);pg.addColorStop(0,'#38bdf8');pg.addColorStop(1,'#818cf8');ctx.fillStyle=pg;
ctx.beginPath();ctx.moveTo(player.x+player.w/2,player.y);ctx.lineTo(player.x+player.w,player.y+player.h);ctx.lineTo(player.x,player.y+player.h);ctx.fill();
ctx.fillStyle='#38bdf8';ctx.shadowBlur=10;ctx.shadowColor='#38bdf8';bullets.forEach(b=>ctx.fillRect(b.x,b.y,b.w,b.h));ctx.shadowBlur=0;
enemies.forEach(e=>{const eg=ctx.createLinearGradient(e.x,e.y,e.x+e.w,e.y+e.h);eg.addColorStop(0,'#f43f5e');eg.addColorStop(1,'#e11d48');ctx.fillStyle=eg;ctx.fillRect(e.x,e.y,e.w,e.h);});
particles.forEach(p=>p.draw());}
function gameOver(){running=false;cancelAnimationFrame(animId);overlay.innerHTML='<h2>Game Over</h2><div id="final-score">Score: '+score+'</div><p>The galaxy needs you! Try again?</p><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
document.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')player.left=true;if(e.key==='ArrowRight')player.right=true;if(e.key===' '){e.preventDefault();player.shoot=true;}});
document.addEventListener('keyup',e=>{if(e.key==='ArrowLeft')player.left=false;if(e.key==='ArrowRight')player.right=false;if(e.key===' ')player.shoot=false;});
init();
</script>`
    ),

  platformer: (title: string) =>
    wrapGame(
      title,
      `<canvas id="c" width="700" height="500"></canvas>
<div id="overlay"><h2>${title}</h2><p>Use arrow keys to move and jump. Collect the gems and reach the flag! Watch out for gaps!</p><button class="start-btn" onclick="startGame()">Play</button></div>
<script>
const canvas=document.getElementById('c'),ctx=canvas.getContext('2d'),overlay=document.getElementById('overlay'),scoreEl=document.getElementById('score');
const W=canvas.width,H=canvas.height,G=0.5,PLAT_H=16;
let player,platforms,gems,score,running,animId,cameraX;
function genLevel(){platforms=[];gems=[];let x=0,y=H-80;
for(let i=0;i<30;i++){const pw=80+Math.random()*120;platforms.push({x,y,w:pw});
if(Math.random()>0.4)gems.push({x:x+pw/2,y:y-30,r:8,collected:false});
x+=pw+30+Math.random()*60;y=Math.max(200,Math.min(H-60,y+(Math.random()-0.5)*80));}
platforms.push({x:x,y:y,w:100,isEnd:true});}
function init(){genLevel();player={x:40,y:platforms[0].y-40,w:24,h:32,vx:0,vy:0,onGround:false,left:false,right:false,jump:false};score=0;cameraX=0;scoreEl.textContent='Score: 0';}
function startGame(){init();overlay.style.display='none';running=true;if(animId)cancelAnimationFrame(animId);loop();}
function loop(){if(!running)return;animId=requestAnimationFrame(loop);update();draw();}
function update(){if(player.left)player.vx=-5;else if(player.right)player.vx=5;else player.vx*=0.8;
if(player.jump&&player.onGround){player.vy=-12;player.onGround=false;}
player.vy+=G;player.x+=player.vx;player.y+=player.vy;player.onGround=false;
platforms.forEach(p=>{if(player.vy>=0&&player.x+player.w>p.x&&player.x<p.x+p.w&&player.y+player.h>p.y&&player.y+player.h<p.y+PLAT_H+player.vy+2){player.y=p.y-player.h;player.vy=0;player.onGround=true;
if(p.isEnd){win();return;}}});
gems.forEach(g=>{if(!g.collected){const dx=player.x+player.w/2-g.x,dy=player.y+player.h/2-g.y;if(Math.sqrt(dx*dx+dy*dy)<g.r+16){g.collected=true;score+=25;scoreEl.textContent='Score: '+score;}}});
if(player.y>H+100)gameOver();
cameraX=player.x-W/3;}
function draw(){ctx.fillStyle='#0f172a';ctx.fillRect(0,0,W,H);
ctx.save();ctx.translate(-cameraX,0);
platforms.forEach(p=>{const g=ctx.createLinearGradient(p.x,p.y,p.x,p.y+PLAT_H);g.addColorStop(0,p.isEnd?'#22c55e':'#475569');g.addColorStop(1,p.isEnd?'#16a34a':'#334155');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(p.x,p.y,p.w,PLAT_H,6);ctx.fill();
if(p.isEnd){ctx.fillStyle='#22c55e';ctx.fillRect(p.x+p.w/2-3,p.y-40,6,40);ctx.fillStyle='#4ade80';ctx.beginPath();ctx.moveTo(p.x+p.w/2+3,p.y-40);ctx.lineTo(p.x+p.w/2+25,p.y-30);ctx.lineTo(p.x+p.w/2+3,p.y-20);ctx.fill();}});
gems.forEach(g=>{if(!g.collected){ctx.fillStyle='#fbbf24';ctx.shadowBlur=12;ctx.shadowColor='#fbbf24';ctx.beginPath();ctx.save();ctx.translate(g.x,g.y);ctx.rotate(Date.now()/500);ctx.moveTo(0,-g.r);for(let i=0;i<5;i++){ctx.lineTo(Math.cos((i*4-1)*Math.PI/5)*g.r*0.4,Math.sin((i*4-1)*Math.PI/5)*g.r*0.4);ctx.lineTo(Math.cos((i*4+2)*Math.PI/10)*g.r,Math.sin((i*4+2)*Math.PI/10)*g.r);}ctx.closePath();ctx.fill();ctx.restore();ctx.shadowBlur=0;}});
const pg=ctx.createLinearGradient(player.x,player.y,player.x+player.w,player.y+player.h);pg.addColorStop(0,'#38bdf8');pg.addColorStop(1,'#818cf8');ctx.fillStyle=pg;ctx.fillRect(player.x,player.y,player.w,player.h);
ctx.fillStyle='#f8fafc';ctx.fillRect(player.x+6,player.y+6,4,4);ctx.fillRect(player.x+14,player.y+6,4,4);
ctx.restore();}
function gameOver(){running=false;cancelAnimationFrame(animId);overlay.innerHTML='<h2>Game Over</h2><div id="final-score">Score: '+score+'</div><p>You fell! Try again?</p><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
function win(){running=false;cancelAnimationFrame(animId);overlay.innerHTML='<h2>You Win!</h2><div id="final-score">Score: '+score+'</div><p>Amazing! You reached the flag!</p><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
document.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')player.left=true;if(e.key==='ArrowRight')player.right=true;if(e.key==='ArrowUp'||e.key===' '){e.preventDefault();player.jump=true;}});
document.addEventListener('keyup',e=>{if(e.key==='ArrowLeft')player.left=false;if(e.key==='ArrowRight')player.right=false;if(e.key==='ArrowUp'||e.key===' ')player.jump=false;});
init();
</script>`
    ),

  pong: (title: string) =>
    wrapGame(
      title,
      `<canvas id="c" width="600" height="400"></canvas>
<div id="overlay"><h2>${title}</h2><p>Use W/S or Up/Down arrows to control your paddle. First to 5 points wins!</p><button class="start-btn" onclick="startGame()">Play</button></div>
<script>
const canvas=document.getElementById('c'),ctx=canvas.getContext('2d'),overlay=document.getElementById('overlay'),scoreEl=document.getElementById('score');
const W=canvas.width,H=canvas.height;
let p1,p2,ball,scores,running,animId;
function init(){p1={x:20,y:H/2-40,w:12,h:80,speed:5,up:false,down:false};p2={x:W-32,y:H/2-40,w:12,h:80,speed:4};ball={x:W/2,y:H/2,r:8,vx:4,vy:3};scores={p1:0,p2:0};scoreEl.textContent='0 - 0';}
function startGame(){init();overlay.style.display='none';running=true;if(animId)cancelAnimationFrame(animId);loop();}
function loop(){if(!running)return;animId=requestAnimationFrame(loop);update();draw();}
function update(){if(p1.up)p1.y=Math.max(0,p1.y-p1.speed);if(p1.down)p1.y=Math.min(H-p1.h,p1.y+p1.speed);
const target=ball.y-p2.h/2;p2.y+=(target-p2.y)*0.06;p2.y=Math.max(0,Math.min(H-p2.h,p2.y));
ball.x+=ball.vx;ball.y+=ball.vy;
if(ball.y-ball.r<0||ball.y+ball.r>H)ball.vy*=-1;
if(ball.x-ball.r<p1.x+p1.w&&ball.y>p1.y&&ball.y<p1.y+p1.h&&ball.vx<0){ball.vx=Math.abs(ball.vx)*1.05;ball.vy+=(ball.y-(p1.y+p1.h/2))*0.1;}
if(ball.x+ball.r>p2.x&&ball.y>p2.y&&ball.y<p2.y+p2.h&&ball.vx>0){ball.vx=-Math.abs(ball.vx)*1.05;ball.vy+=(ball.y-(p2.y+p2.h/2))*0.1;}
if(ball.x<0){scores.p2++;resetBall();}if(ball.x>W){scores.p1++;resetBall();}
scoreEl.textContent=scores.p1+' - '+scores.p2;
if(scores.p1>=5)win('You');if(scores.p2>=5)win('CPU');}
function resetBall(){ball.x=W/2;ball.y=H/2;ball.vx=4*(Math.random()>0.5?1:-1);ball.vy=3*(Math.random()>0.5?1:-1);}
function draw(){ctx.fillStyle='#0f172a';ctx.fillRect(0,0,W,H);
ctx.setLineDash([8,8]);ctx.strokeStyle='#334155';ctx.beginPath();ctx.moveTo(W/2,0);ctx.lineTo(W/2,H);ctx.stroke();ctx.setLineDash([]);
const g1=ctx.createLinearGradient(p1.x,p1.y,p1.x+p1.w,p1.y);g1.addColorStop(0,'#38bdf8');g1.addColorStop(1,'#818cf8');ctx.fillStyle=g1;ctx.beginPath();ctx.roundRect(p1.x,p1.y,p1.w,p1.h,4);ctx.fill();
const g2=ctx.createLinearGradient(p2.x,p2.y,p2.x+p2.w,p2.y);g2.addColorStop(0,'#f43f5e');g2.addColorStop(1,'#e11d48');ctx.fillStyle=g2;ctx.beginPath();ctx.roundRect(p2.x,p2.y,p2.w,p2.h,4);ctx.fill();
ctx.fillStyle='#f8fafc';ctx.shadowBlur=15;ctx.shadowColor='#f8fafc';ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
function win(who){running=false;cancelAnimationFrame(animId);overlay.innerHTML='<h2>'+who+' Wins!</h2><div id="final-score">'+scores.p1+' - '+scores.p2+'</div><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
document.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='w')p1.up=true;if(e.key==='ArrowDown'||e.key==='s')p1.down=true;});
document.addEventListener('keyup',e=>{if(e.key==='ArrowUp'||e.key==='w')p1.up=false;if(e.key==='ArrowDown'||e.key==='s')p1.down=false;});
init();
</script>`
    ),

  breakout: (title: string) =>
    wrapGame(
      title,
      `<canvas id="c" width="600" height="500"></canvas>
<div id="overlay"><h2>${title}</h2><p>Move your mouse to control the paddle. Break all the bricks to win!</p><button class="start-btn" onclick="startGame()">Play</button></div>
<script>
const canvas=document.getElementById('c'),ctx=canvas.getContext('2d'),overlay=document.getElementById('overlay'),scoreEl=document.getElementById('score');
const W=canvas.width,H=canvas.height;
let paddle,ball,bricks,score,lives,running,animId;
const ROWS=5,COLS=10,BW=W/COLS-4,BH=20;
const COLORS=['#f43f5e','#f97316','#fbbf24','#22c55e','#38bdf8'];
function init(){paddle={x:W/2-50,y:H-30,w:100,h:12};ball={x:W/2,y:H-50,r:7,vx:4,vy:-4};bricks=[];score=0;lives=3;
for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)bricks.push({x:c*(BW+4)+2,y:r*(BH+4)+50,w:BW,h:BH,color:COLORS[r],alive:true});
scoreEl.textContent='Score: 0 | Lives: 3';}
function startGame(){init();overlay.style.display='none';running=true;if(animId)cancelAnimationFrame(animId);loop();}
function loop(){if(!running)return;animId=requestAnimationFrame(loop);update();draw();}
function update(){ball.x+=ball.vx;ball.y+=ball.vy;
if(ball.x-ball.r<0||ball.x+ball.r>W)ball.vx*=-1;
if(ball.y-ball.r<0)ball.vy*=-1;
if(ball.y+ball.r>paddle.y&&ball.x>paddle.x&&ball.x<paddle.x+paddle.w&&ball.vy>0){ball.vy=-Math.abs(ball.vy);ball.vx+=(ball.x-(paddle.x+paddle.w/2))*0.1;}
if(ball.y>H+20){lives--;if(lives<=0){gameOver();return;}ball.x=W/2;ball.y=H-50;ball.vx=4*(Math.random()>0.5?1:-1);ball.vy=-4;scoreEl.textContent='Score: '+score+' | Lives: '+lives;}
bricks.forEach(b=>{if(b.alive&&ball.x+ball.r>b.x&&ball.x-ball.r<b.x+b.w&&ball.y+ball.r>b.y&&ball.y-ball.r<b.y+b.h){b.alive=false;ball.vy*=-1;score+=10;scoreEl.textContent='Score: '+score+' | Lives: '+lives;}});
if(bricks.every(b=>!b.alive))win();}
function draw(){ctx.fillStyle='#0f172a';ctx.fillRect(0,0,W,H);
bricks.forEach(b=>{if(b.alive){ctx.fillStyle=b.color;ctx.shadowBlur=6;ctx.shadowColor=b.color;ctx.beginPath();ctx.roundRect(b.x,b.y,b.w,b.h,4);ctx.fill();ctx.shadowBlur=0;}});
const pg=ctx.createLinearGradient(paddle.x,paddle.y,paddle.x+paddle.w,paddle.y);pg.addColorStop(0,'#38bdf8');pg.addColorStop(1,'#818cf8');ctx.fillStyle=pg;ctx.beginPath();ctx.roundRect(paddle.x,paddle.y,paddle.w,paddle.h,6);ctx.fill();
ctx.fillStyle='#f8fafc';ctx.shadowBlur=12;ctx.shadowColor='#f8fafc';ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
function gameOver(){running=false;cancelAnimationFrame(animId);overlay.innerHTML='<h2>Game Over</h2><div id="final-score">Score: '+score+'</div><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
function win(){running=false;cancelAnimationFrame(animId);overlay.innerHTML='<h2>You Win!</h2><div id="final-score">Score: '+score+'</div><p>All bricks destroyed!</p><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
canvas.addEventListener('mousemove',e=>{const rect=canvas.getBoundingClientRect();paddle.x=Math.max(0,Math.min(W-paddle.w,(e.clientX-rect.left)*(W/rect.width)-paddle.w/2));});
init();
</script>`
    ),

  flappy: (title: string) =>
    wrapGame(
      title,
      `<canvas id="c" width="400" height="600"></canvas>
<div id="overlay"><h2>${title}</h2><p>Click or press Space to flap. Navigate through the pipes!</p><button class="start-btn" onclick="startGame()">Play</button></div>
<script>
const canvas=document.getElementById('c'),ctx=canvas.getContext('2d'),overlay=document.getElementById('overlay'),scoreEl=document.getElementById('score');
const W=canvas.width,H=canvas.height;
let bird,pipes,score,running,animId,frame;
function init(){bird={x:80,y:H/2,r:15,vy:0,gravity:0.4,flapForce:-7};pipes=[];score=0;frame=0;scoreEl.textContent='Score: 0';}
function startGame(){init();overlay.style.display='none';running=true;if(animId)cancelAnimationFrame(animId);loop();}
function addPipe(){const gap=150,minY=80,maxY=H-gap-80;const topH=minY+Math.random()*(maxY-minY);pipes.push({x:W,topH,gap,w:52,passed:false});}
function loop(){if(!running)return;animId=requestAnimationFrame(loop);update();draw();}
function update(){frame++;bird.vy+=bird.gravity;bird.y+=bird.vy;
if(frame%90===0)addPipe();
pipes.forEach(p=>{p.x-=2.5;if(!p.passed&&p.x+p.w<bird.x){p.passed=true;score++;scoreEl.textContent='Score: '+score;}
if(bird.x+bird.r>p.x&&bird.x-bird.r<p.x+p.w){if(bird.y-bird.r<p.topH||bird.y+bird.r>p.topH+p.gap)gameOver();}});
pipes=pipes.filter(p=>p.x>-60);
if(bird.y+bird.r>H||bird.y-bird.r<0)gameOver();}
function draw(){const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0f172a');bg.addColorStop(1,'#1e293b');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
pipes.forEach(p=>{const gTop=ctx.createLinearGradient(p.x,0,p.x+p.w,0);gTop.addColorStop(0,'#22c55e');gTop.addColorStop(1,'#16a34a');ctx.fillStyle=gTop;ctx.fillRect(p.x,0,p.w,p.topH);ctx.fillRect(p.x-4,p.topH-20,p.w+8,20);
ctx.fillStyle=gTop;ctx.fillRect(p.x,p.topH+p.gap,p.w,H-p.topH-p.gap);ctx.fillRect(p.x-4,p.topH+p.gap,p.w+8,20);});
ctx.fillStyle='#fbbf24';ctx.shadowBlur=15;ctx.shadowColor='#fbbf24';ctx.beginPath();ctx.arc(bird.x,bird.y,bird.r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
ctx.fillStyle='#0f172a';ctx.beginPath();ctx.arc(bird.x+5,bird.y-3,3,0,Math.PI*2);ctx.fill();
ctx.fillStyle='#f97316';ctx.beginPath();ctx.moveTo(bird.x+bird.r,bird.y);ctx.lineTo(bird.x+bird.r+10,bird.y+3);ctx.lineTo(bird.x+bird.r,bird.y+6);ctx.fill();}
function gameOver(){running=false;cancelAnimationFrame(animId);overlay.innerHTML='<h2>Game Over</h2><div id="final-score">Score: '+score+'</div><p>Keep flapping!</p><button class="start-btn" onclick="startGame()">Play Again</button>';overlay.style.display='flex';}
function flap(){if(running)bird.vy=bird.flapForce;}
document.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();flap();}});
canvas.addEventListener('click',flap);
init();
</script>`
    ),
};

function pickTemplate(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes("snake")) return "snake";
  if (lower.includes("space") || lower.includes("shoot") || lower.includes("invader"))
    return "space";
  if (lower.includes("platform") || lower.includes("jump") || lower.includes("mario"))
    return "platformer";
  if (lower.includes("pong") || lower.includes("paddle") || lower.includes("tennis"))
    return "pong";
  if (lower.includes("breakout") || lower.includes("brick") || lower.includes("arkanoid"))
    return "breakout";
  if (lower.includes("flappy") || lower.includes("bird") || lower.includes("fly"))
    return "flappy";

  const keys = Object.keys(gameTemplates);
  return keys[Math.floor(Math.random() * keys.length)];
}

function extractTitle(prompt: string): string {
  const words = prompt.split(" ").slice(0, 4);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export function getFallbackGame(prompt: string, style: string): StoredGame {
  const templateKey = pickTemplate(prompt);
  const title = extractTitle(prompt);
  const generator = gameTemplates[templateKey];
  const html = generator(title);

  return {
    id: uuidv4(),
    title,
    description: prompt,
    prompt,
    html,
    createdAt: new Date().toISOString(),
    style,
  };
}
