// 動画会員サイト（学びの庭の動画一覧）の公開データ。
// 会員の画面は、このファイルの内容を表示する。管理画面で編集した内容は、そのブラウザにだけ保存され、
// このファイルを書き換えるまで、ほかの会員の画面には反映されない。
// 形は既存の動画会員サイトと同じ「カテゴリ（分野）→ トピック → タスク（動画）」。
// カテゴリの asset は、学びの庭で選ぶ四つの資産（financial / human / relationship / experience）のどれに属するか。
window.MEGURU_VIDEO_SITE_DATA = {
  format: 'meguru-video-site',
  version: 1,
  updatedAt: '2026-12-07T00:00:00.000Z',
  categories: [
    { id: 1, name: '金融資産', asset: 'financial', description: '<p>お金・資産・時間の使い方を、動画で確かめます。</p>', headerText: '', iconColor: '#dfc58b', sortOrder: 10 },
    { id: 2, name: '人的資産', asset: 'human', description: '<p>スキル・健康・習慣など、自分に残る力を育てます。</p>', headerText: '', iconColor: '#8bddbb', sortOrder: 20 },
    { id: 3, name: '関係資産', asset: 'relationship', description: '<p>対話・協力・つながりを、学びの中で見直します。</p>', headerText: '', iconColor: '#86d8ff', sortOrder: 30 },
    { id: 4, name: '経験資産', asset: 'experience', description: '<p>経験と挑戦から得た発見を、次の学びへつなげます。</p>', headerText: '', iconColor: '#b2aef0', sortOrder: 40 },
  ],
  topics: [
    { id: 1, categoryId: 1, name: '物語の導入', description: '', sortOrder: 10 },
  ],
  tasks: [
    {
      id: 1,
      categoryId: 1,
      topicId: 1,
      title: 'めぐるマネーサロンであなたに提供する価値',
      description: '<p>望む暮らしを考えるときは、お金に加えて、自分の力や時間、人との関わり、経験にも目を向けます。</p>',
      vimeoEmbedCode: '<iframe src="https://player.vimeo.com/video/1201818908?h=39b40b2d27" width="640" height="360" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>',
      estimatedTimeLabel: '',
      googleFormEmbedCode: '',
      learningBookId: 'ECHO-V1201818908-01',
      sortOrder: 10,
    },
    {
      id: 2,
      categoryId: 1,
      topicId: 1,
      title: '"既に"成功者になる',
      description: '',
      vimeoEmbedCode: '<iframe src="https://player.vimeo.com/video/1247914285?h=12bb5e3da8" width="640" height="360" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>',
      estimatedTimeLabel: '',
      googleFormEmbedCode: '',
      learningBookId: 'ECHO-V1201818908-01',
      sortOrder: 20,
    },
  ],
  // Vimeo の再生時間（秒）。目安所要時間（再生時間×1.2倍）を、通信を待たずに表示するための控え。
  durations: { 1201818908: 1068, 1247914285: 521 },
}
