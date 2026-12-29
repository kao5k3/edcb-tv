-- 録画後に実行できるバッチの一覧を返す（キーワード予約画面のプルダウン用）。読むだけで何も変えない
local dir=edcb.GetPrivateProfile('SET','ModulePath','','Common.ini')..'\\Bat'
local list={}
for i,v in ipairs(edcb.FindFile(dir..'\\*.bat',0) or {}) do
  if not v.isdir then
    list[#list+1]='"'..((dir..'\\'..v.name):gsub('[\\"]','\\%0'))..'"'
  end
end
local body='['..table.concat(list,',')..']'
mg.write('HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: '..#body
  ..'\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n')
mg.write(body)
