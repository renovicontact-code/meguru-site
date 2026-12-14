// tools/learning-book/chosen-opening-art.py が書き出す（手で直さない）。
// 学びの書がひらくとき、表紙の板の厚み（.opening-cover-edge）に塗る色。本の革の色に合わせる。
export const CHOSEN_BOOK_EDGES: Record<string, { intact: string; worn: string }> = {
  'financial-1': { intact: 'linear-gradient(90deg, #fbe3c2, #bdd675 30%, #a1bb5b 70%, #809a3c)', worn: 'linear-gradient(90deg, #ecceb0, #868057 30%, #6d6943 70%, #52512e)' },
  'financial-2': { intact: 'linear-gradient(90deg, #fbe3c2, #666c44 30%, #4e532e 70%, #323814)', worn: 'linear-gradient(90deg, #ecceb0, #3f3c29 30%, #2c2a1a 70%, #1d1b0e)' },
  'financial-3': { intact: 'linear-gradient(90deg, #fbe3c2, #b9e457 30%, #9cc73b 70%, #7ba713)', worn: 'linear-gradient(90deg, #ecceb0, #7c7d4c 30%, #686a3a 70%, #515427)' },
  'human-1': { intact: 'linear-gradient(90deg, #fbe3c2, #ffecd3 30%, #ffd1b8 70%, #deb098)', worn: 'linear-gradient(90deg, #ecceb0, #ab967d 30%, #a48970 70%, #8d735c)' },
  'human-2': { intact: 'linear-gradient(90deg, #fbe3c2, #ffc288 30%, #eaa76e 70%, #c68750)', worn: 'linear-gradient(90deg, #ecceb0, #98795b 30%, #86664b 70%, #674c34)' },
  'human-3': { intact: 'linear-gradient(90deg, #fbe3c2, #d97445 30%, #ba5a2e 70%, #963c11)', worn: 'linear-gradient(90deg, #ecceb0, #734c35 30%, #593724 70%, #472715)' },
  'relationship-1': { intact: 'linear-gradient(90deg, #fbe3c2, #ff5a4b 30%, #e13c34 70%, #bb0919)', worn: 'linear-gradient(90deg, #ecceb0, #7d4237 30%, #6b3028 70%, #4d1714)' },
  'relationship-2': { intact: 'linear-gradient(90deg, #fbe3c2, #c43a3c 30%, #a51926 70%, #81000d)', worn: 'linear-gradient(90deg, #ecceb0, #5a2a27 30%, #491919 70%, #370d0c)' },
  'relationship-3': { intact: 'linear-gradient(90deg, #fbe3c2, #ff5850 30%, #ee3839 70%, #c7001e)', worn: 'linear-gradient(90deg, #ecceb0, #7e4139 30%, #6f2f2a 70%, #551717)' },
  'experience-1': { intact: 'linear-gradient(90deg, #fbe3c2, #e7e6ff 30%, #cacafa 70%, #a9aad7)', worn: 'linear-gradient(90deg, #ecceb0, #988b80 30%, #827874 70%, #665d5c)' },
  'experience-2': { intact: 'linear-gradient(90deg, #fbe3c2, #b78bf2 30%, #9b71d6 70%, #7a53b4)', worn: 'linear-gradient(90deg, #ecceb0, #715b6b 30%, #5e495a 70%, #413140)' },
  'experience-3': { intact: 'linear-gradient(90deg, #fbe3c2, #e1ecff 30%, #c5cfeb 70%, #a4aec9)', worn: 'linear-gradient(90deg, #ecceb0, #9e9387 30%, #837973 70%, #615956)' },
}
export const DRAGON_WORN_BOOK_EDGE = 'linear-gradient(90deg, #ecceb0, #aa776a 30%, #8e5e52 70%, #6e4137)'
