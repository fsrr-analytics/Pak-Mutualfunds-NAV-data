import { load } from 'cheerio'

const daily = 'https://www.mufap.com.pk/Industry/IndustryStatDaily?tab='
const clean = (text) => text.replace(/\s+/g, ' ').trim()

class MufapError extends Error {
  constructor(diagnostic) {
    super(diagnostic.code)
    this.diagnostic = diagnostic
  }
}

export function reportDiagnostic(error) {
  return error instanceof MufapError ? error.diagnostic : { code: 'unexpected_error' }
}

async function html(url) {
  let body
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(9500), cache: 'no-store' })
    if (!response.ok) {
      const code = response.headers.get('cf-mitigated') === 'challenge'
        ? 'upstream_challenge' : 'upstream_http_error'
      throw new MufapError({ code, status: response.status })
    }
    body = await response.text()
  } catch (error) {
    if (error instanceof MufapError) throw error
    const timedOut = error?.name === 'TimeoutError'
      || ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'].includes(error?.cause?.code)
    throw new MufapError({ code: timedOut ? 'upstream_timeout' : 'upstream_network_error' })
  }
  try {
    return load(body)
  } catch {
    throw new MufapError({ code: 'invalid_html' })
  }
}
function date(s){
 const x=String(s).match(/\b(?:\d{4}-\d\d-\d\d|\d{1,2}[- /][A-Za-z]{3,9}[- ,/]+\d{2,4}|[A-Za-z]{3,9}[- ]\d{1,2}[- ,]+\d{4})\b/)?.[0]
 if(!x)return
 const stamp=Date.parse(/^\d{4}/.test(x)?x:x+' UTC')
 if(Number.isFinite(stamp))return new Date(stamp).toISOString().slice(0,10)
}
const key=n=>n.toLowerCase().replace(/\s+/g,' ').trim()
const rows=$=>$('tr').toArray().map(tr=>$(tr).children('td,th').toArray().map(td=>clean($(td).text())))
export async function dailyTable(i,previous,readPage=html,{allowMirror=false}={}){
 let issue
 for(const base of allowMirror?[daily,daily.replace('www.','mail.')]:[daily]){
 try{
 const url=base+i
 const result=parseDaily(i,url,await readPage(url))
 if(result.d<previous?.d)throw new MufapError({ code: 'older_publication' })
 if(previous?.rows&&Object.keys(previous.rows).length>100&&Object.keys(result.rows).length<Object.keys(previous.rows).length*0.75)throw new MufapError({ code: 'incomplete_table' })
 return result
 }catch(error){issue=error}
 }
 throw issue
}
function parseDaily(i,url,$){
 const result=[],dates=[],today=new Date(Date.now()+18000000).toISOString().slice(0,10)
 let amc=null
 for(const raw of rows($)){
 const offset=i===1?2:i===3?6:8
 const a=!date(raw[offset])&&date(raw[offset+1])?raw.slice(1):raw
 if(a.filter(Boolean).length===1&&/management|investments limited|funds limited/i.test(a.join('')))amc=a.find(Boolean)
 const d=date(a[offset])
 if(!d||d>today||!a[0]||a.length<(i===1?13:9))continue
 dates.push(d)
 result.push(i===1?[a[0],d,a[3],a[4],a[8],a[9],a[10],a[12]]:[key(a[0]),i===3?[a[1],a[3],d,a[7],amc,a[0],a[5]]:[a[5],d]])
 }
 if(!result.length)throw new MufapError({ code: 'no_readable_rows' })
 return {d:dates.sort().at(-1),url,rows:i===1?result:Object.fromEntries(result)}
}

