// Each route uses simulator centimetres. The indicated targets also serve as
// visual landmarks when students compare the sensor trace with their program.
const courses = [
 {route:[[55,80],[80,80]],finish:[80,80]},
 {route:[[55,80],[40,80]],finish:[40,80]},
 {turn:true,finish:[55,80]},
 {route:[[55,80],[65,80],[86,80]],gates:[65,80]},
 {route:[[55,80],[79,80],[79,104],[55,104],[55,80]],finish:[55,80]},
 {route:[[55,80],[70,80],[83,72],[96,80],[111,80]],finish:[96,80]},
 {zone:[83,73,10,14]},
 {zone:[93,73,10,14],gates:[75]},
 {route:[[55,80],[80,80],[90,80]],finish:[75,80]},
 {route:[[55,80],[55,104],[116,104],[116,80]],finish:[110,80]},
 {finish:[105,80]},
 {finish:[105,84]},
 {zone:[91,72,6,16]},
 {finish:[120,80],gates:[99]},
 {signal:true,finish:[70,80]},
 {signal:true,gates:[70],finish:[85,80]},
 {signal:true,finish:[76,80]},
 {zone:[40,73,10,14]},
 {zone:[35,74,12,12],finish:[42,80]},
 {signal:true,zone:[92,73,10,14]}
];
function paintCourse(ctx, mission) {
 const c=courses[mission-1];
 ctx.save();
 if(c.zone){ctx.fillStyle='#bfe7cb';ctx.fillRect(...c.zone);}
 if(c.route){ctx.beginPath();for(const [x,y] of c.route)ctx.lineTo(x,y);
 ctx.strokeStyle='#90adbd';ctx.lineWidth=0.8;ctx.setLineDash([2,2]);ctx.stroke();ctx.setLineDash([]);}
 ctx.strokeStyle='#377b72';ctx.lineWidth=0.8;
 for(const x of c.gates||[]){ctx.beginPath();ctx.moveTo(x,69);ctx.lineTo(x,91);ctx.stroke();}
 if(c.turn){ctx.beginPath();ctx.arc(55,80,13,Math.PI,2*Math.PI);ctx.stroke();}
 if(c.finish){const [x,y]=c.finish;ctx.strokeRect(x-2,y-7,4,14);}
 ctx.font='4px sans-serif';ctx.fillStyle='#284f50';ctx.fillText('출발',49,94);
 if(c.finish)ctx.fillText('목표',c.finish[0]-3,c.finish[1]-9);
 ctx.restore();
}
