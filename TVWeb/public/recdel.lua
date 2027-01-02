-- 録画結果を1件削除する（録画結果画面用）。file=1 を送ったときは、録画ファイルも削除する。
-- ファイルはごみ箱に入らず、元に戻せない。EDCB の「録画情報と一緒にファイルを消す」設定は使わない
dofile(mg.script_name:gsub('[^\\/]*[\\/][^\\/]*$','')..'api\\util.lua')
edcb.htmlEscape=0

local function delete(id,withFile)
  local ri=edcb.GetRecFileInfoBasic(id)
  if not ri then return {err='録画結果が見つかりません'} end
  if ri.protectFlag then return {err='保護されているため削除できません'} end
  local path=ri.recFilePath
  if withFile and path~='' then
    local ext=path:lower():match('%.[^.\\/]*$')
    if ext~='.ts' and ext~='.m2ts' and ext~='.mp4' and ext~='.mpg' then
      return {err='動画ではないファイルは消せません'}
    end
    -- .ts がなく、同じ名前の .mp4 があるときは、画面に出している .mp4 を消す（recfile.lua と同じ判定）
    local target=path
    local base=path:match('^(.*)%.[Tt][Ss]$')
    if base and not edcb.FindFile(path,1) and edcb.FindFile(base..'.mp4',1) then target=base..'.mp4' end
    -- 同じ名前で録り直すと、古い録画結果が新しいファイルを指すことがある。そのファイルは消さない
    for i,v in ipairs(edcb.GetRecFileInfoBasic()) do
      local other=v.recFilePath:lower()
      if v.id~=ri.id and (other==path:lower() or other==target:lower()) then
        return {err='ほかの録画結果も同じファイルを指しているため、ファイルは消せません。「コンテンツも削除する」を外すと、録画結果だけ削除できます'}
      end
    end
    -- 移動や削除で、もう無いときは、録画結果だけ削除する
    if edcb.FindFile(target,1) then
      edcb.os.remove(target)
      if edcb.FindFile(target,1) then
        return {err='ファイルを削除できませんでした。再生中ではありませんか'}
      end
      -- 番組情報とエラーの記録（あれば）
      local folder=edcb.GetPrivateProfile('SET','RecInfoFolder','','Common.ini')
      local moved=folder~='' and PathAppend(folder,path:match('[^\\/]*$'))
      for i,suffix in ipairs({'.program.txt','.err'}) do
        edcb.os.remove(path..suffix)
        if moved then edcb.os.remove(moved..suffix) end
      end
    end
  end
  edcb.DelRecFileInfo(ri.id)
  return {success='削除しました'}
end

local a={err='不正値入力'}
local post=AssertPost()
if post then
  local id=GetVarInt(post,'id',1)
  if id then a=delete(id,mg.get_var(post,'file')=='1') end
end
ResponseJson(a)
