-- 録画結果の .ts がなく、同じ場所に同じ名前の .mp4 があれば、そのパスを返す（録画結果画面用）。
-- 読むだけで何も変えない。リンクには番号だけを受け取り、パスは受け取らない
dofile(mg.script_name:gsub('[^\\/]*[\\/][^\\/]*$','')..'api\\util.lua')
edcb.htmlEscape=0

local mp4=''
local id=GetVarInt(mg.request_info.query_string or '','id',1)
local ri=id and edcb.GetRecFileInfoBasic(id)
if ri then
  local base=ri.recFilePath:match('^(.*)%.[Tt][Ss]$')
  if base and not edcb.FindFile(ri.recFilePath,1) and edcb.FindFile(base..'.mp4',1) then
    mp4=base..'.mp4'
  end
end
ResponseJson({path=mp4})
