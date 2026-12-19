const BASE='http://127.0.0.1:8085/api';
let token='';
async function call(method,path,body){
  const r=await fetch(BASE+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
  const t=await r.text();let d;try{d=JSON.parse(t)}catch(e){d={raw:t.slice(0,120)}}
  return {status:r.status,data:d};
}
function ok(name,cond,extra){console.log((cond?'PASS  ':'FAIL  ')+name+(extra?'  '+extra:''))}
(async()=>{
  // 管理员用邮箱 + 密码登录
  let r=await call('POST','/auth/login',{username:'yuzhikun@yaoqiit.cn',password:'123456'});
  token=r.data.token; ok('邮箱密码登录',r.status===200&&!!token, r.data.error||'');

  r=await call('POST','/customers',{name:'测试客户-张先生',type:'person',phone:'13912345678',source:'官网咨询',level:'normal',status:'consult',tags:'合同纠纷, 高意向'});
  const cid=r.data.id; ok('新增客户',r.status===200&&!!cid, r.data.error||'');

  r=await call('POST','/customers/'+cid+'/consults',{content:'电话咨询合同违约处理',channel:'电话',date:'2026-11-25'});
  ok('记录咨询',r.status===200);

  r=await call('POST','/customers/'+cid+'/followups',{stage:'需求分析',note:'已了解案情'});
  ok('推进跟进',r.status===200);

  r=await call('GET','/customers/'+cid);
  ok('客户详情含咨询/跟进',r.data.consults.length===1&&r.data.followups.length===1);

  r=await call('POST','/cases',{title:'测试客户合同纠纷案',customerId:cid,type:'合同纠纷',court:'北京市朝阳区人民法院',amount:150000,stage:'受理'});
  const caseId=r.data.id; ok('新建案件',r.status===200&&!!caseId, r.data.error||'');

  r=await call('GET','/cases/'+caseId);
  ok('自动生成5个节点',r.data.nodes.length===5);
  const node=r.data.nodes[0];
  r=await call('PUT','/cases/'+caseId+'/nodes/'+node.id,{status:'done'});
  ok('节点完成并重算进度',r.status===200&&r.data.case.progress===20,'progress='+(r.data.case&&r.data.case.progress));

  r=await call('POST','/cases/'+caseId+'/docs',{name:'起诉状.pdf',ext:'pdf',size:204800});
  ok('登记文书',r.status===200);

  r=await call('POST','/contracts',{customerId:cid,title:'委托代理合同',amount:150000,received:50000,signDate:'2026-11-20',caseId});
  const ctId=r.data.id; ok('新建合同',r.status===200, r.data.error||'');

  r=await call('POST','/contracts/'+ctId+'/receipt',{amount:30000,date:'2026-11-24'});
  ok('登记回款',r.status===200&&r.data.received===80000,'received='+(r.data.received||r.data.error));

  r=await call('POST','/finances',{type:'cost',category:'差旅费',amount:1200,date:'2026-11-24',caseId,note:'开庭差旅'});
  ok('登记成本',r.status===200);

  r=await call('POST','/todos',{title:'补充证据提交',caseId,customerId:cid,dueDate:'2026-11-28'});
  const todoId=r.data.id; ok('新增待办',r.status===200);
  r=await call('PUT','/todos/'+todoId,{status:'done'});
  ok('完成待办',r.status===200&&r.data.status==='done');

  r=await call('GET','/api/dashboard'.replace('/api',''));
  r=await call('GET','/dashboard');
  ok('看板接口',r.status===200&&r.data.cards.activeCases>0);

  r=await call('GET','/finance/summary');
  ok('经营核算',r.status===200&&r.data.income>0,'利润 '+r.data.profit);

  // 交接流程
  r=await call('GET','/users');
  const active=r.data.items.filter(u=>u.status==='active');
  const from=active[0], to=active[1];
  r=await call('POST','/handovers',{fromUserId:from.id,toUserId:to.id});
  const hid=r.data.id;
  ok('发起交接',r.status===200,`客户${r.data.customerCount} 案件${r.data.caseCount}`);
  r=await call('PUT','/handovers/'+hid,{items:{customerArchive:true,openCases:true,nodes:true,documents:true,newOwner:true}});
  ok('完成交接(数据移交)',r.status===200&&r.data.status==='done');
  const fromAfter=(await call('GET','/users')).data.items.find(u=>u.id===from.id);
  ok('交接后账号状态保持不变',fromAfter.status==='active');

  // 权限
  token='';
  r=await call('GET','/dashboard');
  ok('未登录被拦截',r.status===401);

  r=await call('POST','/auth/login',{username:'lisi',password:'wrong'});
  ok('错误密码被拒绝',r.status===401);
})();
