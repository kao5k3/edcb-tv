-- ライブラリ画面用に、動画フォルダの中の1つのフォルダの中身を返す。読むだけで何も変えない。
-- 起点のフォルダは同じ場所の config.json の library.root。それより外は見られない
local function reply(status,body)
  mg.write('HTTP/1.1 '..status..'\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: '..#body
    ..'\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n')
  mg.write(body)
end
local function quote(s)
  return '"'..s:gsub('[\\"]','\\%0'):gsub('%c',function(c) return ('\\u%04x'):format(c:byte()) end)..'"'
end

local f=(edcb.io or io).open(mg.script_name:gsub('[^\\/]*$','')..'config.json','rb')
local config=f and f:read('*a') or ''
if f then f:close() end
local root=config:match('"library"%s*:%s*{%s*"root"%s*:%s*"([^"]+)"')
if not root then
  return reply('500 Internal Server Error','{"error":"config.json に library.root がありません"}')
end
root=root:gsub('\\\\','\\'):gsub('[\\/]+$','')

-- path は起点からの相対で、区切りは /
local path=mg.get_var(mg.request_info.query_string or '','path') or ''
local dir=root
if path~='' then
  for part in (path..'/'):gmatch('([^/]*)/') do
    if part=='' or part=='.' or part=='..' or part:find('[\\:*?"<>|%c]') then
      return reply('400 Bad Request','{"error":"フォルダの指定が正しくありません"}')
    end
    dir=dir..'\\'..part
  end
end

local found=edcb.FindFile(dir..'\\*',0)
if not found then
  return reply('404 Not Found','{"error":"フォルダが見つかりません"}')
end
local list={}
for i,v in ipairs(found) do
  local ext=v.name:lower():match('%.[^.]*$')
  if v.name~='.' and v.name~='..' and (v.isdir or ext=='.ts' or ext=='.mp4' or ext=='.mpg') then
    list[#list+1]='{"name":'..quote(v.name)..',"dir":'..tostring(v.isdir and true or false)
      ..',"time":'..(os.time(v.mtime) or 0)..'}'
  end
end
reply('200 OK','['..table.concat(list,',')..']')
