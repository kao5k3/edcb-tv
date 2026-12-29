# edcb-tv

EDCB で、マウスだけでテレビの視聴・録画・再生ができるようにする画面と、再生PC用の TVLauncher です。

録画PCに [EDCB](https://github.com/xtne6f/EDCB) と
[EDCB Material WebUI](https://github.com/EMWUI/EDCB_Material_WebUI) が入っていることが前提です
（その `HttpPublic/api/` を使います）。

放送中の番組をクリックすると、再生PCの TVTest がその局を開きます。
番組表と予約一覧では、録画の予約と取り消しができます。

| フォルダ | 内容 | 置く場所 |
|---|---|---|
| `TVWeb/` | 画面のソース（React + TypeScript + Vite） | 開発PC |
| `dist/TV/` | ビルドした画面（Git の対象外） | 録画PCの `EDCB\HttpPublic\TV\` |
| `TVLauncher/` | `tvlauncher://` のリンクを受けて TVTest を起動する | 再生PC |

## 設定ファイル

どちらも Git の対象外です。ない場合は見本をコピーして作ります。

| ファイル | 見本 | 内容 |
|---|---|---|
| `TVWeb/public/config.json` | `config.sample.json` | 表示する局と順番、更新間隔（分）、番組表の日数と高さ |
| `TVLauncher/config.ini` | `config.sample.ini` | TVTest の場所、BonDriver、起動オプション、一覧の URL |

TVTest の有効な局から `config.json` を作り直すには、`TVWeb/` で次を実行します（手で消した局は元に戻ります）。

```powershell
npm run channels -- "C:\TVTest\BonDriver_Splitter.ch2"
```

地デジと BS・CS で BonDriver が分かれている場合は、`.ch2` を2つ並べて指定します。

```powershell
npm run channels -- "C:\TVTest\BonDriver_T.ch2" "C:\TVTest\BonDriver_S.ch2"
```

## ビルド

`build.bat` をダブルクリックすると、画面（`dist\TV`）と TVLauncher（`TVLauncher\bin\TVLauncher.exe`）の
テストとビルドをまとめて実行します。インストールや、ほかの PC へのコピーはしません。
先に `TVWeb/public/config.json` を作っておきます。

## 画面を作って録画PCに置く

画面だけを作る場合は、次を実行します。

```powershell
cd TVWeb
npm install
npm test
npm run build
```

できた `dist\TV` フォルダを、録画PCの `C:\PT2\EDCB\HttpPublic\TV` にコピーします。
コピー先の `HttpPublic` の、ほかのフォルダは変えません。

## 再生PCに登録する

`TVLauncher` フォルダの `install.bat` をダブルクリックします。

- `%LOCALAPPDATA%\TVLauncher` に exe と `config.ini` をコピーします。
- 現在のユーザーに `tvlauncher://` を登録します。
- デスクトップに「テレビ」のアイコンを作ります。アイコンは TVLauncher を起動し、ブラウザーを
  最大化して開きます（ブラウザーを直接起動すると、最大化されないことがあるためです）。

`config.ini` を変えたら、もう一度実行します。解除は `uninstall.ps1` です。

ブラウザーは Edge、なければ Chrome を使います（`config.ini` の `BrowserPath` で指定もできます）。

### 別の PC に入れる

1. TVTest で視聴できる状態にします。
2. `TVLauncher` フォルダをコピーします。
3. `config.ini` の `TVTestPath`、`BonDriver`、`StartUrl` をその PC に合わせます。
   地デジと BS・CS で BonDriver が分かれている場合は、`BonDriver=地デジ用,BS・CS用` の順に
   カンマで区切って書きます。「−」「＋」ボタンは、開いている BonDriver の中で局を切り替えます。
   `StartUrl` は HTTPS（ポート 5511）にします。その PC に録画PCの証明書の登録が必要です。
4. コピーしたフォルダの `install.bat` をダブルクリックします。

初めて番組をクリックすると、ブラウザーが「TVLauncher を開きますか」と確認します。
「常に許可する」の欄があれば、チェックを入れてから開きます。

## 変更を反映する

| 変更した場所 | 手順 |
|---|---|
| `TVLauncher/` | `build.bat` → `TVLauncher` フォルダを再生PCへコピー → 再生PCで `install.bat` |
| `TVWeb/` | `build.bat` → `dist\TV` の中身を録画PCの `HttpPublic\TV` へコピー → 「テレビ」の画面で F5 |

- 再生PCで `config.ini` を変えている場合は、コピーで上書きしないようにします
  （`config.ini` を除いてコピーするか、先に退避します）。
- 録画PCへは `index.html` を最後にコピーします。
- 録画PCで `styles.css` や `config.json` を直接編集している場合は、上書きする前に見比べます。

## 使い方

- デスクトップの「テレビ」を開き、番組を押します。
- 右上の「終了してスリープ」を押すと5秒のカウントダウンが始まり（「キャンセル」で中止）、0になるとTVTest・再生ソフト・「テレビ」の画面を閉じて
  パソコンをスリープします（ほかのアプリは閉じません）。
- 局を変えるには、TVTest で切り替えるか、一覧に戻って別の番組を押します。
- 局を順に切り替えるときは、「とじる」の左の「−」「＋」を押します（`ChannelButtons=off` で消せます）。
- 「番組表」を押すと、「テレビ」の画面の番組表が手前に開きます。TVTest は動いたままです（`ProgramGuideButton=off` で消せます）。
  「視聴する」を押すか、番組表の画面を閉じると TVTest に戻ります。
- 終わるときは、マウスを動かすと右上に出る「× とじる」を押します。
  消えるまでの時間は `CloseButtonHideMs`（ミリ秒。0 は止めるとすぐ消える）で変えられます。
  ボタンがいらないときは、`config.ini` で `CloseButton=off` にします。

## 録画の予約

- 放送中の番組を押すと、詳細の画面に「視聴する」が出ます。押すと TVTest で開きます。
- 番組表の上の局名を押すと、その局の1週間の番組表になります。「← 番組表にもどる」で戻ります。
- 番組表は、マウスの左ボタンを押したまま動かすと、表示する局と時間を変えられます。
- 番組表で番組を押し、「録画する」を押します。録画設定は EDCB の標準（Default）です。
- 予約一覧では、左の「録画予約」「無効」を押すと切り替わります（確認はありません。予約は削除しません）。
- 予約一覧で行（ラベル以外）を押すと詳細の画面が開き、「予約削除」で予約を消せます。
  キーワードで入った予約は、削除してもまた登録されます。
- 「検索」（キーワード予約）では、条件を変えるたびに当てはまる番組（約8日先まで）が表示されます。
  「このキーワードで予約する」で登録します。左の一覧から登録済みを選ぶと、内容の変更・無効化ができます。
  削除は、一覧の右端の × を押します。
  「メモ」を入れて登録・保存すると、一覧にはキーワードの代わりにメモが表示されます。
  「ジャンル」は大分類を1つ選んで絞り込めます。複数や中分類などの指定は「E3 で指定した内容」と表示され、
  選び直さなければ残ります。
  この画面にない設定（録画時間の長さの条件など）は、保存しても残ります。
  見つかった番組の「録画予約」「無効」は、予約一覧と同じく押して切り替えられます。
  番組表の番組の画面にある「キーワード予約」からは、条件（番組のジャンルも）を入れた状態で開きます。
  録画後のバッチの初期値は config.json の keyword で変えられます。
- 「録画結果」で行を押し、「再生する」を押すと、再生ソフトで録画を開きます。
  再生ソフトを全画面にするには PlayerOptions=/fullscreen にします。全画面の間は、マウスを動かすと
  右上に「× とじる」が出ます（CloseButton=off で消せます）。
  録画ファイルが移動か削除されていると、「再生する」は押せません。移動した動画は「ライブラリ」から再生します。
  TVTest で視聴中の場合は、TVTest を閉じてから開きます。行を押した画面の「削除」で、
  録画結果を削除できます。「コンテンツも削除する」にチェックがあると、録画ファイルも消えます（元に戻せません）。
  - config.ini の PlayerPath（再生ソフト）、RecordedPathFrom（録画PC上の録画フォルダ）、
    RecordedPathTo（このPCから見た同じフォルダ。共有フォルダ）を設定して、install.ps1 を実行します。
- 「ライブラリ」では、録画PCの動画フォルダ（config.json の library.root）をたどって、.ts .mp4 .mpg を
  再生できます。行を押すとすぐに再生します。上のフォルダ名を押すと、その場所に移動します。並び順は新しい順（同じ時刻は名前順）で、名前順にも
  切り替えられます。フォルダの新しさは、そのフォルダの直下が最後に変わった日時です。
  再生PCでは config.ini の RecordedPathTo が同じフォルダを指している必要があります。
- 番組表の枠の左端の色はジャンルを表します。色は styles.css の .genre-N で変えられます。
- 見た目は TVWeb/public/styles.css で指定しています。ビルドは不要で、このファイルを録画PCの
  HttpPublic/TV/styles.css に上書きして F5 を押すと反映されます。
- 予約一覧では、放送時間内の有効な予約を「録画中」と表示します（時刻で判定し、実際に録画できて
  いるかは調べません）。「録画中」を押すと、確認なしで録画が止まります。録画中に
  止めると予約を削除します（録画結果に残すため。キーワードの予約はまた登録されます）。
- 番組表の詳細の画面で「録画する」「予約削除」「無効」を押すと、画面が閉じます。「予約削除」は予約を消し、
  「無効」は予約を残して録画しないようにします。録画中は「予約削除」だけが出て、確認なしで止まります。
  無効にした番組は「録画する」で元に戻せます。
- キーワードで入った予約は、「予約削除」してもまた登録されます。録画したくないときは「無効」を使います。
- 時刻指定の予約は番組表には表示されません。予約一覧で確認します。

## 開発

```powershell
cd TVWeb
npm run dev    # http://localhost:5173/TV/
```

`/api` は `.env.local` の `EDCB_URL` に中継されます（見本は `.env.sample`）。
TVLauncher のリンク検査のテストは `TVLauncher\test.ps1` です。

## ライセンス

[MIT License](LICENSE)
