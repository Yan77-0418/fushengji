/* 示例数据：一个人的生平事迹（以"周明远"为中心，供时间树整理用） */
(function (global) {
  'use strict';

  function d(y, m, day) { return new Date(y, m - 1, day, 9, 0).toISOString(); }

  /* 主题（原"分类树"，此处降为人生主题，一级即可） */
  var categories = [
    { id: 'c_grow', dim: 'theme', parentId: '', name: '求学成长', sort: 1, color: '#1b58c4' },
    { id: 'c_work', dim: 'theme', parentId: '', name: '职业生涯', sort: 2, color: '#0f6f7a' },
    { id: 'c_tech', dim: 'theme', parentId: '', name: '技术钻研', sort: 3, color: '#6b3fa0' },
    { id: 'c_home', dim: 'theme', parentId: '', name: '家庭生活', sort: 4, color: '#137a4d' },
    { id: 'c_honor', dim: 'theme', parentId: '', name: '荣誉时刻', sort: 5, color: '#b06a00' },
    { id: 'c_pub', dim: 'theme', parentId: '', name: '公益服务', sort: 6, color: '#c0341d' },
    { id: 'c_turn', dim: 'theme', parentId: '', name: '健康与转折', sort: 7, color: '#5a6781' }
  ];


  var subjects = [
    {
      id: 'sb_me', name: '周明远', type: 'person', avatar: '', org: '城东供电所',
      title: '本人 · 变电检修', intro: '1975 年生，1997 年入职，干了二十八年检修。想把一辈子的事，按时间理清楚。',
      status: 'active', createdAt: d(2024, 1, 1)
    },
    { id: 'sb_m', name: '李素芬', type: 'person', avatar: '👵', org: '家庭', title: '母亲', intro: '一个人把三个孩子拉扯大，最见不得我熬夜。', status: 'active', createdAt: d(2024, 1, 1) },
    { id: 'sb_d', name: '周小雨', type: 'person', avatar: '👧', org: '家庭', title: '女儿', intro: '2003 年出生，现在也成了工程师。', status: 'active', createdAt: d(2024, 1, 1) },
    { id: 'sb_t', name: '王建国', type: 'person', avatar: '', org: '检修分公司', title: '师傅', intro: '带我入行的老师傅，一句话我记了半辈子："活儿要干得让人放心。"', status: 'active', createdAt: d(2024, 1, 1) },
    { id: 'sb_u', name: '城东供电所', type: 'org', avatar: '🏢', org: '省电力公司', title: '工作单位', intro: '待了二十多年的地方。', status: 'active', createdAt: d(2024, 1, 1) }
  ];

  var deeds = [
    {
      id: 'dd01', title: '考上电力学校，第一次离开县城', subjectIds: ['sb_me'], occurredAt: d(1993, 9, 1), location: '老家县城汽车站',
      categoryId: 'c_grow',
      content: '拿着录取通知书，背着一床棉被上了长途车。母亲塞给我三十块钱，说别省着吃。那是我第一次离开县城。',
      result: '三年后以专业前三名毕业，也第一次知道"电"是要拿命去小心对待的东西。',
      keywords: ['入学', '离家'], source: '本人回忆', status: 'done', attachmentIds: ['as01']
    },
    {
      id: 'dd02', title: '入职检修班，第一次爬变压器', subjectIds: ['sb_me', 'sb_u'], occurredAt: d(1997, 7, 12), location: '城东变电所',
      categoryId: 'c_work',
      content: '报到第二天就跟着班组去现场。爬到变压器上时腿是抖的，师傅在下面喊："别往下看，看手里的活。"',
      result: '从那天起养成一个习惯：上设备前，先把工具一件件数清楚。',
      keywords: ['入职', '第一次'], source: '本人回忆', status: 'done', attachmentIds: []
    },
    {
      id: 'dd03', title: '师傅教我的第一句话', subjectIds: ['sb_me', 'sb_t'], occurredAt: d(1998, 3, 18), location: '检修工区',
      categoryId: 'c_work',
      content: '一次收工后，师傅把我叫住："活儿要干得让人放心——人不在现场，别人也敢拍胸脯说没问题。"这句话我记了半辈子。',
      result: '后来我带徒弟，第一堂课讲的也是这句。',
      keywords: ['师傅', '教诲'], source: '本人回忆', status: 'done', attachmentIds: []
    },
    {
      id: 'dd04', title: '第一次独立处置故障', subjectIds: ['sb_me'], occurredAt: d(1999, 8, 6), location: '35kV 城东线',
      categoryId: 'c_tech',
      content: '深夜两点接到告警，一个人在杆上排查了两个小时，最后发现是一处线夹松动。下杆时天已经蒙蒙亮。',
      result: '第一次觉得"我能行"。那晚的抢修记录我一直留着。',
      keywords: ['抢修', '第一次'], source: '抢修记录本', status: 'done', attachmentIds: ['as02']
    },
    {
      id: 'dd05', title: '结婚', subjectIds: ['sb_me'], occurredAt: d(2001, 10, 1), location: '老家',
      categoryId: 'c_home',
      content: '单位分的单身宿舍改成了婚房，十六平米。同事们凑钱送了一台电风扇。',
      result: '这一年起，家里多了一盏等我回去的灯。',
      keywords: ['结婚'], source: '家庭相册', status: 'done', attachmentIds: ['as03']
    },
    {
      id: 'dd06', title: '女儿出生', subjectIds: ['sb_me', 'sb_d'], occurredAt: d(2003, 5, 20), location: '市妇幼保健院',
      categoryId: 'c_home',
      content: '在产房外走了整整一夜。护士抱出来给我看时，我手都不敢伸。',
      result: '从此检修记录本背面，多了些她成长的身高标记。',
      keywords: ['女儿', '出生'], source: '家庭相册', status: 'done', attachmentIds: ['as04']
    },
    {
      id: 'dd07', title: '当上班长', subjectIds: ['sb_me'], occurredAt: d(2005, 4, 8), location: '检修分公司',
      categoryId: 'c_work',
      content: '带九个人的班。第一次开班前会，我把"安全"两个字讲了二十分钟，自己都觉得啰嗦。',
      result: '班组连续五年零违章，这是我最看重的一件事。',
      keywords: ['班长', '任职'], source: '本人回忆', status: 'done', attachmentIds: []
    },
    {
      id: 'dd08', title: '冰灾抢修，在山上住了十一天', subjectIds: ['sb_me'], occurredAt: d(2008, 1, 26), location: '青峰山区',
      categoryId: 'c_work',
      content: '线路覆冰倒杆，道路封死。我们背着工具徒步进山，住在老乡家的堂屋，靠炭火烤化工具上的冰。',
      result: '十一天抢通三条主线，下山时鞋底全开了胶。那年春节是在山上过的。',
      keywords: ['冰灾', '抢修'], source: '抗冰救灾纪念册', status: 'done', attachmentIds: ['as05']
    },
    {
      id: 'dd09', title: '第一次拿到"青年岗位能手"', subjectIds: ['sb_me'], occurredAt: d(2009, 5, 4), location: '省公司礼堂',
      categoryId: 'c_honor',
      content: '上台领奖时，我把奖状攥得出了汗。回来就把它压在了工具箱底下。',
      result: '母亲把奖状复印件贴在堂屋墙上，贴了整整六年。',
      keywords: ['荣誉', '青年岗位能手'], source: '荣誉证书', status: 'done', attachmentIds: ['as06']
    },
    {
      id: 'dd10', title: '自造"快装操作杆"，作业时间缩短三分之二', subjectIds: ['sb_me'], occurredAt: d(2013, 6, 15), location: '检修实训基地',
      categoryId: 'c_tech',
      content: '嫌接线端子拆装太慢，就自己画图、找废料做，前后改了四十七次，手上全是口子。',
      result: '单次作业从 52 分钟降到 17 分钟，拿了实用新型专利，后来全省推广。',
      keywords: ['创新', '专利'], source: '专利证书', status: 'done', attachmentIds: ['as07']
    },
    {
      id: 'dd11', title: '父亲走的那年，我学会了慢下来', subjectIds: ['sb_me'], occurredAt: d(2012, 11, 3), location: '老家',
      categoryId: 'c_turn',
      content: '赶回去时已经晚了。整理遗物时发现他记着我每一次出工的日子，密密麻麻写了半本。',
      result: '从那年起，我每年雷打不动休一次陪母亲的假。',
      keywords: ['父亲', '转折'], source: '本人回忆', status: 'done', attachmentIds: []
    },
    {
      id: 'dd12', title: '被评为劳动模范', subjectIds: ['sb_me'], occurredAt: d(2015, 4, 28), location: '省公司礼堂',
      categoryId: 'c_honor',
      content: '发言稿写了三遍，最后上台只说了两句：活是大家干的，我不过是没走开。',
      result: '女儿那天坐在台下，后来她说，那是她第一次觉得爸爸"挺厉害"。',
      keywords: ['劳模'], source: '荣誉证书', status: 'done', attachmentIds: ['as08']
    },
    {
      id: 'dd13', title: '带第一个徒弟', subjectIds: ['sb_me'], occurredAt: d(2016, 9, 5), location: '检修工区',
      categoryId: 'c_work',
      content: '小伙子第一次上杆就慌了。我没批评他，让他先在地面看了半个月。',
      result: '三年后他成了班组技术骨干，现在也叫我"师傅"。',
      keywords: ['带徒'], source: '本人回忆', status: 'done', attachmentIds: []
    },
    {
      id: 'dd14', title: '开始做志愿服务，结对帮扶山区学生', subjectIds: ['sb_me'], occurredAt: d(2017, 3, 12), location: '青峰乡中心学校',
      categoryId: 'c_pub',
      content: '第一次去学校，孩子们把椅子擦了三遍才让我坐。回来后我拉了七个同事一起结对。',
      result: '十年来资助了十一个孩子，其中一个去年考上了师范大学。',
      keywords: ['志愿服务', '助学'], source: '帮扶台账', status: 'done', attachmentIds: ['as09']
    },
    {
      id: 'dd15', title: '母亲住院，我在病房改完了方案', subjectIds: ['sb_me', 'sb_m'], occurredAt: d(2018, 8, 20), location: '市中心医院',
      categoryId: 'c_turn',
      content: '白天守着，夜里在走廊灯下改检修方案。母亲醒来看见，说了句："别熬了，妈没事。"',
      result: '方案后来被评为优秀，可我总觉得那页纸上有一块是皱的——是水滴。',
      keywords: ['母亲', '住院'], source: '本人回忆', status: 'done', attachmentIds: []
    },
    {
      id: 'dd16', title: '四十五岁拿下本科文凭', subjectIds: ['sb_me'], occurredAt: d(2019, 12, 20), location: '自考办',
      categoryId: 'c_grow',
      content: '考了六年，挂过两科。同考场的小伙子比我女儿还小两岁。',
      result: '拿到毕业证那天，我给师傅发了张照片，他回了一句："好小子。"',
      keywords: ['自考', '学历'], source: '毕业证书', status: 'done', attachmentIds: ['as10']
    },
    {
      id: 'dd17', title: '疫情期间保电四十天没回家', subjectIds: ['sb_me'], occurredAt: d(2020, 2, 8), location: '城东供电所',
      categoryId: 'c_work',
      content: '所里封闭值守，我主动留在所里。每天两班倒，睡在值班室的行军床上。',
      result: '辖区医院、隔离点零停电。女儿把饭菜放在所门口，隔着铁栅栏递给我。',
      keywords: ['疫情', '保电'], source: '单位简报', status: 'done', attachmentIds: []
    },
    {
      id: 'dd18', title: '在建党百年大会上讲了自己的故事', subjectIds: ['sb_me'], occurredAt: d(2021, 6, 28), location: '省公司礼堂',
      categoryId: 'c_honor',
      content: '讲了十二分钟，没用稿子。讲了师傅那句话，讲了山上的十一天。',
      result: '散会后几个年轻同事来找我说："叔，我也想干到您这个岁数。"',
      keywords: ['演讲'], source: '活动录像', status: 'done', attachmentIds: ['as11']
    },
    {
      id: 'dd19', title: '五十岁学数据中台，成了"老学生"', subjectIds: ['sb_me'], occurredAt: d(2022, 4, 15), location: '数字化部',
      categoryId: 'c_tech',
      content: '第一次看数据模型图，脑子嗡的一下。厚着脸皮跟着小年轻们学了半年，笔记记了三本。',
      result: '后来牵头打通了运检和营销两套系统的数据，年轻人反过来叫我"周工"。',
      keywords: ['转型', '数据中台'], source: '项目总结', status: 'done', attachmentIds: ['as12']
    },
    {
      id: 'dd20', title: '试飞无人机巡检，第一次飞丢了', subjectIds: ['sb_me'], occurredAt: d(2023, 5, 18), location: '青峰山试点线路',
      categoryId: 'c_tech',
      content: '第一趟就撞了树，机器掉进山沟。我带着徒弟下去找了两个小时，找回来时壳都裂了。',
      result: '半年后这套方法把巡检效率提高了四倍，那台摔过的机器我留着。',
      keywords: ['无人机', '巡检'], source: '试点报告', status: 'done', attachmentIds: []
    },
    {
      id: 'dd21', title: '母亲八十大寿，我第一次请假一周', subjectIds: ['sb_me', 'sb_m'], occurredAt: d(2024, 3, 16), location: '老家院子',
      categoryId: 'c_home',
      content: '摆了六桌，把我这些年拍的照片洗出来贴了满墙。母亲一张一张看，看到抗冰那张时哭了。',
      result: '这一周我把二十八年欠家里的假期，还了九天。',
      keywords: ['母亲', '八十大寿'], source: '家庭相册', status: 'done', attachmentIds: ['as13']
    },
    {
      id: 'dd22', title: '拿到行业数字化转型标杆案例', subjectIds: ['sb_me'], occurredAt: d(2024, 11, 8), location: '行业年会',
      categoryId: 'c_honor',
      content: '五十岁转行做数据，居然还拿了行业奖。上台时我说："老骨头也能长新肉。"台下笑了。',
      result: '案例被收录进行业年报，女儿在台下举着手机录像。',
      keywords: ['行业奖', '数字化'], source: '获奖证书', status: 'done', attachmentIds: ['as14']
    },
    {
      id: 'dd23', title: '迎峰度夏，连续三十六小时抢通主变', subjectIds: ['sb_me'], occurredAt: d(2025, 7, 18), location: '500kV 东湖变电站',
      categoryId: 'c_work',
      content: '主变油色谱异常，48 小时内不排除就要影响四十万人用电。在四十度的变压器区查了一百二十八个测试点。',
      result: '提前十一小时恢复送电。这是我退休前最后一次大活。',
      keywords: ['迎峰度夏', '抢修'], source: '生产日报', status: 'done', attachmentIds: ['as15']
    },
    {
      id: 'dd24', title: '整理这一辈子的记录，做成一棵时间树', subjectIds: ['sb_me'], occurredAt: d(2025, 9, 10), location: '家中书房',
      categoryId: 'c_turn',
      content: '翻出二十八个笔记本、三张工作票、一摞照片。想把一辈子的事按时间理清楚，留给女儿，也留给自己。',
      result: '就从 1993 年那个汽车站开始吧。',
      keywords: ['整理', '时间树'], source: '本人记录', status: 'draft', attachmentIds: []
    }
  ];

  var assets = [
    { id: 'as01', name: '1993 年入学通知书', type: 'image', url: 'https://example.com/photo/1993-admission.jpg', note: '边角已经磨破', source: '家中旧物', uploader: '周明远', deedIds: ['dd01'], createdAt: d(2025, 9, 1) },
    { id: 'as02', name: '1999 年抢修记录本扫描件', type: 'doc', url: 'https://example.com/doc/1999-repair.pdf', note: '第一页有我当时的字', source: '个人留存', uploader: '周明远', deedIds: ['dd04'], createdAt: d(2025, 9, 1) },
    { id: 'as03', name: '结婚照', type: 'image', url: 'https://example.com/photo/2001-wedding.jpg', note: '十六平米的婚房', source: '家庭相册', uploader: '周明远', deedIds: ['dd05'], createdAt: d(2025, 9, 1) },
    { id: 'as04', name: '女儿出生那天', type: 'image', url: 'https://example.com/photo/2003-baby.jpg', note: '手都不敢伸', source: '家庭相册', uploader: '周明远', deedIds: ['dd06'], createdAt: d(2025, 9, 1) },
    { id: 'as05', name: '2008 冰灾现场照片', type: 'image', url: 'https://example.com/photo/2008-ice.jpg', note: '鞋底全开了胶', source: '抗冰纪念册', uploader: '周明远', deedIds: ['dd08'], createdAt: d(2025, 9, 2) },
    { id: 'as06', name: '青年岗位能手证书', type: 'doc', url: 'https://example.com/doc/2009-award.pdf', note: '母亲贴在墙上六年', source: '个人留存', uploader: '周明远', deedIds: ['dd09'], createdAt: d(2025, 9, 2) },
    { id: 'as07', name: '实用新型专利证书', type: 'doc', url: 'https://example.com/doc/2013-patent.pdf', note: '改了四十七次', source: '知识产权证书', uploader: '周明远', deedIds: ['dd10'], createdAt: d(2025, 9, 2) },
    { id: 'as08', name: '劳动模范证书', type: 'doc', url: 'https://example.com/doc/2015-lm.pdf', note: '女儿坐在台下', source: '个人留存', uploader: '周明远', deedIds: ['dd12'], createdAt: d(2025, 9, 3) },
    { id: 'as09', name: '帮扶学生来信', type: 'doc', url: 'https://example.com/doc/2017-letter.pdf', note: '十一年，十一封信', source: '青峰乡学校', uploader: '周明远', deedIds: ['dd14'], createdAt: d(2025, 9, 3) },
    { id: 'as10', name: '自考本科毕业证', type: 'doc', url: 'https://example.com/doc/2019-diploma.pdf', note: '考了六年', source: '自考办', uploader: '周明远', deedIds: ['dd16'], createdAt: d(2025, 9, 3) },
    { id: 'as11', name: '建党百年演讲录像', type: 'video', url: 'https://example.com/video/2021-speech.mp4', note: '十二分钟，没用稿子', source: '单位宣传', uploader: '周明远', deedIds: ['dd18'], createdAt: d(2025, 9, 4) },
    { id: 'as12', name: '数据中台学习笔记', type: 'doc', url: 'https://example.com/doc/2022-notes.pdf', note: '三本笔记', source: '个人留存', uploader: '周明远', deedIds: ['dd19'], createdAt: d(2025, 9, 4) },
    { id: 'as13', name: '母亲八十大寿照片墙', type: 'image', url: 'https://example.com/photo/2024-birthday.jpg', note: '贴了满墙', source: '家庭相册', uploader: '周明远', deedIds: ['dd21'], createdAt: d(2025, 9, 4) },
    { id: 'as14', name: '行业标杆案例证书', type: 'doc', url: 'https://example.com/doc/2024-case.pdf', note: '老骨头也能长新肉', source: '行业年会', uploader: '周明远', deedIds: ['dd22'], createdAt: d(2025, 9, 5) },
    { id: 'as15', name: '2025 抢修现场照片', type: 'image', url: 'https://example.com/photo/2025-repair.jpg', note: '退休前最后一次大活', source: '生产日报', uploader: '周明远', deedIds: ['dd23'], createdAt: d(2025, 9, 5) }
  ];

  /* 故事集（原"专题"，此处为个人向的合集） */
  var topics = [
    {
      id: 'tp1', name: '我这二十八年', purpose: '个人年谱',
      intro: '从 1993 年那个汽车站，到 2025 年最后一次抢修。按时间排下来，就是我这一辈子干活的样子。',
      cover: '#1b58c4', filter: {}, deedIds: ['dd01', 'dd02', 'dd04', 'dd07', 'dd08', 'dd10', 'dd12', 'dd16', 'dd19', 'dd23'],
      order: ['dd01', 'dd02', 'dd04', 'dd07', 'dd08', 'dd10', 'dd12', 'dd16', 'dd19', 'dd23'], exports: [], createdAt: d(2025, 9, 10)
    },
    {
      id: 'tp2', name: '抢修记忆', purpose: '专题故事',
      intro: '那些半夜被叫起来、在山里住十一天、在四十度里查一百二十八个点的日子。',
      cover: '#c0341d', filter: {}, deedIds: ['dd04', 'dd08', 'dd17', 'dd23'],
      order: ['dd04', 'dd08', 'dd17', 'dd23'], exports: [], createdAt: d(2025, 9, 10)
    },
    {
      id: 'tp3', name: '家里的灯', purpose: '家庭纪念',
      intro: '结婚、女儿出生、母亲住院、八十大寿。干了一辈子活，家里那盏灯一直等我回去。',
      cover: '#137a4d', filter: {}, deedIds: ['dd05', 'dd06', 'dd11', 'dd15', 'dd21'],
      order: ['dd05', 'dd06', 'dd11', 'dd15', 'dd21'], exports: [], createdAt: d(2025, 9, 10)
    }
  ];

  var users = [
    { id: 'u1', name: '周明远', role: 'admin', dept: '本人', authType: 'pass', avatar: '', status: 'active' }
  ];

  var logs = [
    { id: 'log_1', at: d(2025, 9, 10), user: '周明远', action: '开始整理', target: '我这二十八年', detail: '把笔记本和照片翻了出来' }
  ];

  /* 「世界」示例帖：家人/师傅视角为模拟数据（真实交流需要后端） */
  var posts = [
    {
      id: 'p1', authorId: 'sb_t', authorName: '王建国', authorAvatar: '🧑‍🏭',
      deedId: 'dd08', title: '看到明远记的 2008 年冰灾，那十一天我也在',
      content: '这小子背着工具走得比谁都快。住我家堂屋那十一天，炭火烤化工具上的冰，他弄得最起劲，鞋底开了胶还说不冷。我就知道，这小子靠得住。',
      themeName: '职业生涯', imageIds: ['as05'], likes: 23, liked: false, faved: false,
      comments: [{
        id: 'pc1', by: '周小雨', text: '王师傅，我爸回家也老提这事。', at: d(2025, 9, 12),
        replies: [
          { id: 'pr1', by: '王建国', text: '那十一天他睡我家长凳，起来第一句问的是线路通没通。', at: d(2025, 9, 12) },
          { id: 'pr2', by: '周明远', text: '王师傅家的炭火，我记一辈子。', at: d(2025, 9, 13) }
        ]
      }],
      createdAt: d(2025, 9, 12)
    },
    {
      id: 'p2', authorId: 'sb_d', authorName: '周小雨', authorAvatar: '👧',
      deedId: 'dd12', title: '爸爸领劳模那年，我坐在台下第三排',
      content: '2015 年 4 月 28 日，省公司礼堂。他发言稿写了三遍，上台只说了两句："活是大家干的，我不过是没走开。"那天我第一次觉得，我爸这人，挺厉害的。',
      themeName: '荣誉时刻', imageIds: ['as08'], likes: 41, liked: false, faved: true,
      comments: [],
      createdAt: d(2025, 9, 14)
    },
    {
      id: 'p3', authorId: 'sb_m', authorName: '李素芬', authorAvatar: '👵',
      deedId: 'dd09', title: '明远他妈也上来说两句',
      content: '2009 年那张奖状，复印件我在堂屋墙上贴了整整六年。来个人我就说：看看我家老大。他不让我贴，我偏贴。',
      themeName: '荣誉时刻', imageIds: ['as06'], likes: 35, liked: false, faved: false,
      comments: [],
      createdAt: d(2025, 9, 15)
    },
    {
      id: 'p4', authorId: 'sb_me', authorName: '周明远', authorAvatar: '🧑‍🔧',
      deedId: 'dd24', title: '我想把这一辈子的事，理成一棵树',
      content: '翻出二十八个笔记本、三张工作票、一摞照片。从 1993 年那个汽车站开始，一件件写。写好了挂在这儿，给女儿看，也给以后的自己看。',
      themeName: '健康与转折', imageIds: [], likes: 8, liked: false, faved: false,
      comments: [],
      createdAt: d(2025, 9, 16)
    },
    {
      id: 'p5', authorId: 'sb_d', authorName: '周小雨', authorAvatar: '👧',
      deedId: '', title: '爸爸的笔记本里夹着我小学的奖状',
      content: '回家帮忙翻旧物，在他 1999 年那本抢修记录本里，发现夹着我三年级得的"三好学生"奖状，边角都软了。他嘴上说随手放的，我看他眼睛在笑。',
      themeName: '家庭生活', imageIds: [], likes: 19, liked: false, faved: false, shares: 2, faves: 1,
      comments: [{ id: 'pc5', by: '周明远', text: '那可是我最重要的档案之一。', at: d(2025, 9, 10) }],
      createdAt: d(2025, 9, 10)
    },
    {
      id: 'p6', authorId: 'sb_t', authorName: '王建国', authorAvatar: '🧑‍🏭',
      deedId: 'dd04', title: '他改我图纸那晚，我把"放心"两个字记住了',
      content: '1999 年带他画第一张接线图，他把我画错的线一根根描出来，没骂人，就说了一句：图上差一毫米，现场差一条命。这话说给我，也说给他自己。',
      themeName: '技术钻研', imageIds: [], likes: 27, liked: false, faved: false, shares: 1, faves: 0,
      comments: [],
      createdAt: d(2025, 9, 9)
    },
    {
      id: 'p7', authorId: 'sb_m', authorName: '李素芬', authorAvatar: '👵',
      deedId: 'dd05', title: '老大 2001 年结婚，十六平米的屋子挤满人',
      content: '那时候家里穷，婚房就十六平米。来喝喜酒的邻居挤了一屋子，炕上都站着人。他媳妇没嫌一句，一家人和和美美把日子过起来了。',
      themeName: '家庭生活', imageIds: ['as03'], likes: 31, liked: false, faved: false, shares: 0, faves: 0,
      comments: [],
      createdAt: d(2025, 9, 8)
    },
    {
      id: 'p8', authorId: 'sb_me', authorName: '周明远', authorAvatar: '🧑‍🔧',
      deedId: 'dd01', title: '1993 年从县汽车站坐大巴去省城报到',
      content: '背着一床新棉被、两身换洗衣裳，兜里揣着母亲缝的六十块钱。大巴开了六个小时，我一路都在背安全规程——后来才知道，学校根本不考这个。',
      themeName: '求学成长', imageIds: ['as01'], likes: 22, liked: false, faved: false, shares: 3, faves: 2,
      comments: [{ id: 'pc8', by: '王建国', text: '第一天报到就把规程背熟了的，全所就你一个。', at: d(2025, 9, 7) }],
      createdAt: d(2025, 9, 7)
    },
    {
      id: 'p9', authorId: 'sb_d', authorName: '周小雨', authorAvatar: '👧',
      deedId: 'dd14', title: '爸爸资助的那个学生，婚礼上坐了主桌',
      content: '去年那个学生结婚，请柬上写着"请周叔叔一家坐主桌"。十一年，十一封信，爸爸从来没跟我们说过。原来他省下的烟钱都变成了别人的学费。',
      themeName: '公益服务', imageIds: [], likes: 45, liked: false, faved: false, shares: 5, faves: 2,
      comments: [],
      createdAt: d(2025, 9, 6)
    },
    {
      id: 'p10', authorId: 'sb_t', authorName: '王建国', authorAvatar: '🧑‍🏭',
      deedId: 'dd23', title: '退休前最后一次大活，他还是抢着上杆',
      content: '2025 年那回 35kV 抢修，年轻人拦他：周工您都这岁数了。他说：手艺在身上一天，就得上一天。上去下来，活干得比谁都漂亮。',
      themeName: '职业生涯', imageIds: ['as15'], likes: 38, liked: false, faved: false, shares: 2, faves: 1,
      comments: [{ id: 'pc10', by: '周小雨', text: '王师傅，我爸回家把这事讲了两遍。', at: d(2025, 9, 5) }],
      createdAt: d(2025, 9, 5)
    },
    {
      id: 'p11', authorId: 'sb_m', authorName: '李素芬', authorAvatar: '👵',
      deedId: 'dd20', title: '他生病那年瞒着我们，出院才说',
      content: '2020 年他住院半个月，电话里只说"出差"。出院回家瘦了一圈，我追着问才讲实话。他说不是故意瞒，是不想让我夜里睡不着。',
      themeName: '健康与转折', imageIds: [], likes: 52, liked: false, faved: false, shares: 1, faves: 3,
      comments: [],
      createdAt: d(2025, 9, 4)
    },
    {
      id: 'p12', authorId: 'sb_me', authorName: '周明远', authorAvatar: '🧑‍🔧',
      deedId: 'dd10', title: '为了那个专利，图纸改了四十七遍',
      content: '2013 年那个实用新型，前后改了四十七版。最后一批图纸我留到现在，每一版都写了日期和改哪儿了。现在看，第四十版和第四十七版就差一根引线。',
      themeName: '技术钻研', imageIds: ['as07'], likes: 26, liked: false, faved: false, shares: 0, faves: 0,
      comments: [],
      createdAt: d(2025, 9, 3)
    },
    {
      id: 'p13', authorId: 'sb_d', authorName: '周小雨', authorAvatar: '👧',
      deedId: 'dd16', title: '爸爸四十岁开始自考，我上初中他上高中',
      content: '他在灯下做题，我在旁边写作业，六年考完本科。现在我也成了工程师，桌上学他的样子摆了一摞笔记。他没说过要我争气，他就自己做给我看。',
      themeName: '求学成长', imageIds: ['as10'], likes: 47, liked: false, faved: false, shares: 4, faves: 2,
      comments: [{ id: 'pc13', by: '李素芬', text: '那几年他夜里两点睡，我给他留的门灯。', at: d(2025, 9, 2) }],
      createdAt: d(2025, 9, 2)
    },
    {
      id: 'p14', authorId: 'sb_t', authorName: '王建国', authorAvatar: '🧑‍🏭',
      deedId: 'dd07', title: '农网改造那两年，他一个月跑坏一双鞋',
      content: '2005 到 2007 年农网改造，他带着我们一个村一个村跑。有一回雨天勘线，他的胶鞋底整个掉下来，用绳子绑上接着走。那两年，全镇的灯都亮得踏实。',
      themeName: '职业生涯', imageIds: [], likes: 33, liked: false, faved: false, shares: 1, faves: 0,
      comments: [],
      createdAt: d(2025, 9, 1)
    },
    {
      id: 'p15', authorId: 'sb_m', authorName: '李素芬', authorAvatar: '👵',
      deedId: 'dd21', title: '八十大寿那面照片墙，是他亲手贴的',
      content: '2024 年我八十大寿，他提前一个礼拜翻出几十年的照片，一面墙从左贴到右：有他小时候的，有他爸的，也有重孙的。他站墙边给我一张张讲，讲着讲着自己红了眼。',
      themeName: '家庭生活', imageIds: ['as13'], likes: 58, liked: false, faved: false, shares: 2, faves: 3,
      comments: [],
      createdAt: d(2025, 8, 31)
    },
    {
      id: 'p16', authorId: 'sb_me', authorName: '周明远', authorAvatar: '🧑‍🔧',
      deedId: 'dd18', title: '建党百年演讲，十二分钟没用稿子',
      content: '2021 年所里让我讲一堂党课。我准备了十二分钟，没带稿子，就讲 2008 年冰灾那十一天：停电的村子、炭火上的工具、老乡塞来的热鸡蛋。讲完台下没人说话，过了两秒才鼓掌。',
      themeName: '荣誉时刻', imageIds: [], likes: 29, liked: false, faved: false, shares: 0, faves: 1,
      comments: [],
      createdAt: d(2025, 8, 30)
    }
  ];

  global.SeedData = {
    build: function () {
      return {
        version: 2,
        subjects: JSON.parse(JSON.stringify(subjects)),
        deeds: JSON.parse(JSON.stringify(deeds)),
        categories: JSON.parse(JSON.stringify(categories)),
        tags: [],
        topics: JSON.parse(JSON.stringify(topics)),
        assets: JSON.parse(JSON.stringify(assets)),
        posts: JSON.parse(JSON.stringify(posts)),
        users: JSON.parse(JSON.stringify(users)),
        logs: JSON.parse(JSON.stringify(logs)),
        meta: { appName: '浮生记', owner: 'sb_me' },
        session: { userId: '', via: '', at: '' }
      };
    },
    /* 新账号的空白起点：保留主题字典与「本人」主体，其余为空，不塞示例内容 */
    blank: function (ownerName) {
      var nm = ownerName || '我';
      return {
        version: 3,
        subjects: [{
          id: 'sb_me', name: nm, type: 'person', avatar: '', org: '',
          title: '本人', intro: '', status: 'active', createdAt: new Date().toISOString()
        }],
        deeds: [],
        categories: JSON.parse(JSON.stringify(categories)),
        tags: [], topics: [], assets: [], posts: [], logs: [],
        meta: { appName: '浮生记', owner: 'sb_me', demo: false }
      };
    },
    /* 供旧库补齐的示例帖（p5–p16，不含 p1–p4，避免与旧库已有帖重复） */
    extraPosts: function () {
      return JSON.parse(JSON.stringify(posts.filter(function (p) { return p.id !== 'p1' && p.id !== 'p2' && p.id !== 'p3' && p.id !== 'p4'; })));
    }
  };
})(window);
