/* ============================================================
   Sabacc Datapad: the achievements everyone can see (v0.4.33).
   Shared by the page and the server. The rules that decide who has
   earned what are in server/awards.js. The secret achievements are
   not here: server/secrets.js holds their names, rules and artwork,
   and the server sends each one only once it has been earned.
   ============================================================ */
(function(root){
"use strict";
/* id, name, group, how to earn it, [levels], short wording for a level. No levels: a one-off */
const LIST=[
['regular','Regular','all','Finish nights of Sabacc.',[1,10,25,50,100],n=>n===1?'Finish 1 night':`Finish ${n} nights`],
['winning-hand','Winning Hand','all','Win games of any kind.',[1,25,50,100,250],n=>n===1?'Win 1 game':`Win ${n} games`],
['winning-streak','Winning Streak','all','Win games in a row.',[3,5,10,15,20],n=>`Win ${n} in a row`],
['night-champion','Night Champion','all','Finish nights with the most credits.',[1,5,10,25,50],n=>n===1?'Win 1 night':`Win ${n} nights`],
['old-rivals','Old Rivals','all','Finish nights with the same player.',[5,10,20,35,50],n=>`${n} nights together`],
['full-table','Full Table','all','Win games with six players.',[1,3,5,10,20],n=>n===1?'Win 1 game':`Win ${n} games`],
['double-up','Double Up','all','Finish a night with a multiple of your Starting Credits.',[2,3,4],n=>`${n} times your start`],
['all-rounder','All-Rounder','all','Win a game of Kessel Sabacc, Coruscant Shift and Corellian Spike.'],
['on-a-roll','On a Roll','kessel','Reveal Sabaccs in a row, carrying on from one game to the next.',[2,4,6,8,10],n=>`${n} Sabaccs in a row`],
['card-collector','Card Collector','kessel','Play different Shift Cards.',[4,8,12,16],n=>n===16?'Play all 16':`Play ${n} cards`],
['prime-time','Prime Time','kessel','Win rounds with Prime Sabacc.',[1,3,5,10,25],n=>n===1?'Win 1 round':`Win ${n} rounds`],
['last-chip','Last Chip Standing','kessel','Win games after being down to one chip.',[1,3,5,10,20],n=>n===1?'Win 1 game':`Win ${n} games`],
['cheap-shot','Cheap Shot','kessel','Win a round with Cheap Sabacc, a pair of 6s.'],
['double-agent','Double Agent','kessel','Win a round holding two Impostors.'],
['pure-class','Pure Class','kessel','Reveal a Pure Sabacc, both Sylops.'],
['flawless','Flawless','kessel','Win a game without losing a single chip.'],
['bullseye','Bullseye','shift','Win deals by hitting the target exactly.',[1,5,10,25,50],n=>n===1?'Hit it once':`Hit it ${n} times`],
['cold-stare','Cold Stare','shift','Win deals because everyone else folded.',[1,5,10,25,50],n=>n===1?'Win 1 deal':`Win ${n} deals`],
['suits-you','Suits You','shift','Win a tied deal on the target shape.'],
['clean-sweep','Clean Sweep','shift','Win every deal in a game.'],
['pride-leader','Leader of the Pride','redlion','Win games of Red Lion Shift.',[1,5,10,25,50],n=>n===1?'Win 1 game':`Win ${n} games`],
['lions-share','Lion’s Share','redlion','Win a big pot, measured in buy-ins.',[3,4,6,8,10],n=>`Worth ${n} buy-ins`],
['steady-paw','Steady Paw','redlion','Win a game by staying on every turn.'],
['on-your-feet','Land on Your Feet','redlion','Win a game after a Sabacc Shift changes your hand.'],
['know-hands','Know Your Hands','spike','Reveal different named hands.',[3,5,7,9,12],n=>n===12?'All 12 hands':`${n} different hands`],
['zero-hero','Zero Hero','spike','Win games with a hand of exactly zero.',[1,5,10,25,50],n=>n===1?'Win 1 game':`Win ${n} games`],
['jackpot','Jackpot','spike','Take the Sabacc Pot.',[1,3,5,10,20],n=>n===1?'Take it once':`Take it ${n} times`],
['pure-luck','Pure Luck','spike','Win a game with Pure Sabacc, two Sylops.'],
].map(([id,name,group,how,levels,say])=>({id,name,group,how,levels:levels||null,say:say||null}));
/* the stacks whose number is a best so far, rather than a running count */
const BEST=['winning-streak','double-up','on-a-roll','lions-share','old-rivals'];
const TIERS=['Bronze','Silver','Gold','Platinum','Diamond'];
const api={LIST,BEST,TIERS,SECRETS:9,BY:Object.fromEntries(LIST.map(a=>[a.id,a]))};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccAchievements=api;
})(typeof globalThis!=='undefined'?globalThis:this);
