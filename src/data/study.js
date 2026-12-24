export const categories=['课件','课堂笔记','课堂文字','作业与练习'];
export const weights=[['课程项目',45],['随堂与平时',15],['期末考试',40]];
export const assessment={
  date:'2026-12-29', week:'第 16 周 · 周二', label:'随堂考核',
  calendar:'https://jwc.sjtu.edu.cn/info/1252/127301.htm'
};
export const topics=[
 {id:'process',name:'软件过程',note:'2026-10-10',slide:'14023919',description:'把开发活动组织成可检查的阶段。不同过程模型对需求稳定性、反馈频率和风险的要求不同。',concepts:['过程模型','迭代反馈','风险分析']},
 {id:'elicitation',name:'需求获取',note:'2026-10-20',slide:'14116659',description:'从利益相关者的目标与实际工作入手，通过访谈、观察和原型发现需求，并记录分歧。',concepts:['利益相关者','访谈与观察','原型验证']},
 {id:'models',name:'需求建模',note:'2026-10-27',slide:'14187426',description:'用不同的模型解释系统边界、交互以及数据的含义，让同一项需求可以被讨论和检验。',concepts:['用例边界','数据流图','数据字典']},
 {id:'design',name:'软件设计',note:'2026-11-03',slide:'14253945',description:'把需求转成模块和接口。设计时同时考虑职责的内聚程度与模块间依赖。',concepts:['职责划分','模块内聚','接口契约']},
 {id:'architecture',name:'架构设计',note:'2026-11-10',slide:'14324703',description:'在系统层面选择组织方式，明确组件之间的依赖，以及质量要求带来的取舍。',concepts:['分层架构','组件关系','质量属性']},
];
export const questions=[
 ['q1','process',29,'process','需求仍在快速变化时，哪种做法最便于尽早发现理解偏差？',['先冻结所有需求','短周期交付可用原型并收集反馈','等到系统测试再让用户参与'],'B','短周期原型让用户看到可运行的行为，团队可以尽早修正假设。'],
 ['q2','elicitation',8,'elicitation','老师希望“查资料更方便”。访谈时，哪一个追问更能得到可用的需求？',['上次找课件时，你从哪里开始，哪一步最费时？','是否同意系统使用微服务？','你喜欢蓝色还是黑色？'],'A','先了解具体任务和障碍，才能判断应改善搜索、分类还是权限。'],
 ['q3','models',21,'models','两位开发者对“提交时间”的含义理解不同，最适合在哪里统一说明？',['甘特图','部署图','数据字典'],'C','数据字典能定义数据项的语义、格式与约束，避免把创建、提交和更新时间混用。'],
 ['q4','elicitation',66,'models','画课程资料系统的用例图时，“学生”应该放在哪里？',['系统边界外，作为参与者','资料类的属性列表里','系统边界内，作为一个功能'],'A','参与者代表与系统交互的外部角色，用例位于系统边界内。'],
 ['q5','design',37,'design','课程笔记从本地文件迁到数据库，哪种设计更能减少修改？',['让每个页面直接拼查询语句','把存储路径写入所有组件','由统一存储接口提供读取与写入'],'C','界面依赖稳定接口后，存储方式的变化主要由实现层承担。'],
 ['q6','design',33,'design','某模块同时负责导出报表、发送通知和计算评分。最值得优先检查什么？',['源文件名是否够短','这些职责是否有共同的变化原因','能否减少注释数量'],'B','经常独立变化的职责放在一起，会扩大修改影响范围。'],
 ['q7','architecture',49,'architecture','为同一套课程数据新增手机界面时，分层架构通常能复用什么？',['桌面页面尺寸','鼠标悬停交互','读取资料与保存进度的服务'],'C','交互层可以因设备而异，业务服务可在明确接口下复用。'],
 ['q8','architecture',70,'architecture','新方案降低了响应时间，却让部署和维护更复杂。这首先属于哪种问题？',['质量属性之间的取舍','某一条语句语法错误','数据库列名拼写错误'],'A','架构决策常需同时权衡性能、复杂度与可维护性。'],
 ['se-iteration','process',22,'process','团队每两周交付一个可运行的版本，并按反馈修订上一版功能。哪一点最能体现迭代？',['拆小任务','反复评估和改进已交付的部分','每次新增相同数量的功能'],'B','迭代的关键是根据评估结果改进已有成果。只拆小任务并不保证有反馈。'],
 ['se-prototype','elicitation',14,'elicitation','同学说“选课要方便”，却很难说明操作细节。怎样尽早弄清需求？',['先选数据库','直接定稿界面','让同学用低成本原型完成一次选课，观察卡点'],'C','原型让使用者通过具体操作表达需求，便于澄清模糊的描述。']
].map(([id,chapter,page,topic,stem,options,letter,why])=>({
 id,topic,stem,options,answer:letter.charCodeAt(0)-65,why,chapter,page
}));
export function sourceForTopic(topic){return 'canvas-file-'+topic.slide;}
export function noteForTopic(topic){return 'reviewed-note-'+topic.note;}
export function dateInShanghai(value=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(value);}
export function buildPlan(start,exam,minutes,misses={},courseTopics=topics,usedToday=0){
 const first=Date.parse(start+'T00:00:00Z'),last=Date.parse(exam+'T00:00:00Z');
 if(!Number.isFinite(first)||!Number.isFinite(last)||last<=first||minutes<25)return [];
 const slots=Math.floor(minutes/25);
 const days=Math.ceil((last-first)/86400000);
 const offset=Math.min(slots,Math.max(0,Math.floor(usedToday)));
 return [...courseTopics].sort((a,b)=>(misses[b.id]||0)-(misses[a.id]||0)).slice(0,days*slots-offset).map((t,i)=>({topic:t.id,date:new Date(first+Math.floor((i+offset)/slots)*86400000).toISOString().slice(0,10),done:false}));
}

