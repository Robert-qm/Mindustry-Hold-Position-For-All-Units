// ============================================================
//  全单位原地驻守 / Hold Position For All Units
//  Mindustry v8 (Build 159+) 纯脚本模组
// ------------------------------------------------------------
//  原版 UnitStance.holdPosition 只有 BuilderAI / RepairAI 会读取，
//  战斗 AI（CommandAI）完全不看它，所以直接把姿态塞进单位数据没有效果。
//
//  本脚本做两件事：
//    1. 把 holdPosition 写进每种单位的 stances 列表（指令栏出现按钮）
//    2. 带 CommandAI 的单位在驻守时"不再产生移动指令"，
//       而不是"把单位钉死在坐标上"。
//
//  关键点：位移全部交给引擎自己的单位碰撞物理（v8 的 PhysicsProcess
//  按质量把互相穿插的圆形刚体软推开），脚本只负责撤掉"想往前冲"的加速度。
//  这样被挤开时和原版维修单位一样是软的，不会出现卡墙、回弹、抽搐。
// ============================================================

(function(){

var HOLD, PURSUE, CommandAIc;

try{
    HOLD = UnitStance.holdPosition;
    PURSUE = UnitStance.pursueTarget;
    CommandAIc = Packages.mindustry.ai.types.CommandAI;
}catch(e){
    print("[原地驻守] 跳过：当前版本没有 UnitStance 系统（需要 v8 / Build 159+）");
    return;
}

// ------------------------------------------------------------
//  可调参数（想更"硬"或更"软"就改这里）
// ------------------------------------------------------------

/** 停稳前的柔性刹车：每帧保留的速度比例。0.92 大约半秒滑停。 */
var BRAKE = 0.92;
/** 速度低于"自身航速 × 该比例"时视为已经停稳。 */
var SETTLE_RATIO = 0.05;
/** 允许的自由位移（格）。这个范围内完全交给碰撞物理，脚本一动不动。 */
var DEADZONE = 1.0;
/** 被挤开太远时走回去的速度 = 单位自身速度 × 该系数。 */
var RETURN_SPEED = 0.5;
/** 环绕型单位（flare / horizon / quad）会自己往切向加速，这里只轻轻抑制。 */
var CIRCLE_DAMP = 0.5;

// ------------------------------------------------------------
//  状态表：单位 id -> {unit, x, y, settled, pursue}
// ------------------------------------------------------------
var states = {};

var tileSize = (Vars.tilesize || 8);

/** 撤掉一切"移动类"指令。注意不要碰 target，否则武器会失去目标。 */
function clearMovement(ai){
    if(ai.attackTarget != null || ai.targetPos != null || ai.commandQueue.size > 0){
        ai.clearCommands();
    }
}

function updateUnit(u){
    var ai = u.controller();
    if(!(ai instanceof CommandAIc)) return;

    var id = u.id;
    var st = states[id];

    // 没在驻守：清掉状态，并把用户原本的"追击目标"还回去
    if(!ai.hasStance(HOLD)){
        if(st != null){
            delete states[id];
            if(st.pursue){
                ai.setStance(PURSUE);
            }
        }
        return;
    }

    // 新建 / 单位 id 被复用时重建
    if(st == null || st.unit != u){
        st = states[id] = {unit: u, x: u.x, y: u.y, settled: false, pursue: false};
    }

    // 1) 屏蔽移动指令来源（右键移动、编队移动、AI 追击都由这三个字段驱动）
    clearMovement(ai);

    // 2) 关掉自动追击，否则 CommandAI 每帧都会重新下发"冲上去"的指令
    if(ai.hasStance(PURSUE)){
        ai.disableStance(PURSUE);
        st.pursue = true;
    }

    // 3) 还没停稳（刚点驻守、还在滑行）：锚点跟着走，并做柔性刹车
    if(!st.settled){
        st.x = u.x;
        st.y = u.y;
        u.vel.scl(BRAKE);
        var stopSpeed = Math.max(u.speed() * SETTLE_RATIO, 0.01);
        if(u.vel.len() < stopSpeed) st.settled = true;
        return;
    }

    // 4) 停稳后：DEADZONE 之内什么都不做，纯物理软碰撞
    var dx = st.x - u.x, dy = st.y - u.y;
    // 大体型单位给它更大的自由位移，免得一直被自己的体积顶来顶去
    var dead = Math.max(DEADZONE * tileSize, (u.hitSize || 0) * 0.75);
    var d2 = dx * dx + dy * dy;

    // 5) 被挤开超过 DEADZONE 才慢慢走回原位（只改速度，不瞬移）
    if(d2 > dead * dead){
        var d = Math.sqrt(d2);
        // 越靠近原位走得越慢，到边缘自然停住，不会来回抽
        var over = (d - dead * 0.5) / (2 * tileSize);
        over = over > 1 ? 1 : (over < 0 ? 0 : over);
        var sp = u.speed() * RETURN_SPEED * over;
        u.vel.set(dx / d * sp, dy / d * sp);
        return;
    }

    // 6) 环绕型单位（flare / horizon / quad）会自己往切向加速，这里轻轻压住
    if(u.type.circleTarget){
        u.vel.scl(CIRCLE_DAMP);
    }
}

var unitCons = cons(updateUnit);

// ------------------------------------------------------------
//  1. 给所有单位类型补上驻守姿态
// ------------------------------------------------------------
Events.on(ContentInitEvent, cons(function(e){
    var count = 0;
    Vars.content.units().each(cons(function(u){
        if(u.stances != null && !u.stances.contains(HOLD)){
            u.stances.add(HOLD);
            count++;
        }
    }));
    print("[原地驻守] 已为 " + count + " 种单位添加「原地驻守」姿态");
}));

// ------------------------------------------------------------
//  2. 每帧接管（Trigger.update 在实体更新之前触发，正好在 AI 之前）
// ------------------------------------------------------------
Events.run(Trigger.update, run(function(){
    if(!Vars.state.isGame() || Vars.state.isPaused() || Vars.net.client()) return;
    if(Groups.unit.size == 0) return;
    Groups.unit.each(unitCons);
}));

// ------------------------------------------------------------
//  清理
// ------------------------------------------------------------
Events.on(UnitDestroyEvent, cons(function(e){
    delete states[e.unit.id];
}));

Events.on(WorldLoadEvent, cons(function(e){
    states = {};
}));

})();
