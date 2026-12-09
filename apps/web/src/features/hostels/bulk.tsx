import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { BedDouble, Building2, Check, DoorOpen, Download, FileSpreadsheet, HardDrive, Layers, Plus, RefreshCw, Trash2, UploadCloud } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ErrorState, Input, Table } from '@/components/ui/surfaces'
import { authorized } from '@/services/api'
import { Field, Heading, inventory, itemName, Menu, Pager, Picker, root, selectClass, useInventory, type Institute, type Issue, type Preview, type Stats, type Summary } from './inventory'

const fileTypes = { csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
const post = <T,>(path: string, body: unknown) => authorized<T>(inventory + path, { method: 'POST', body: JSON.stringify(body) })

async function download(path: string, name: string, body?: unknown) {
  const data = await authorized<Blob>(inventory + path, body ? { method: 'POST', body: JSON.stringify(body) } : {}, true)
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Totals({ summary }: { summary: Summary }) {
  return <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-4">
    {[['Rooms to create', summary.rooms], ['Beds to create', summary.beds], ['Rooms to update', summary.updated], ['Rooms to skip', summary.skipped]].map(([label, value]) =>
      <div key={label}><dt className="text-xs text-slate-600">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>)}
  </dl>
}

function BatchGauge({percent,reduceMotion}:{percent:number;reduceMotion:boolean}) {
  const active=Math.round(percent/100*22)
  return <div className="relative mx-auto mt-4 w-full max-w-[250px]"><svg viewBox="0 0 240 145" className="w-full" role="img" aria-label={`Batch conflict check ${percent} percent`}><title>{percent}% conflict-free batch</title>{Array.from({length:22},(_,index)=>{const angle=Math.PI+Math.PI*index/21;const x=120+88*Math.cos(angle),y=124+88*Math.sin(angle);return <motion.line key={index} x1={x-5*Math.sin(angle)} y1={y+5*Math.cos(angle)} x2={x+5*Math.sin(angle)} y2={y-5*Math.cos(angle)} stroke={index<active?'#6366F1':'#E2E8F0'} strokeWidth="7" strokeLinecap="round" initial={reduceMotion?false:{opacity:0}} animate={{opacity:1}} transition={{duration:reduceMotion?0:.2,delay:reduceMotion?0:index*.012}}/>})}</svg><span className="absolute left-1/2 top-[40%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{percent}%</span></div>
}

function Review({ data, report }: { data: Preview; report?: (issues: Issue[]) => void }) {
  const [page, setPage] = useState(1)
  const [issuePage, setIssuePage] = useState(1)
  return <div className="space-y-4">
    <Totals summary={data.summary} />
    {!!data.issues.length && <section className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-4" aria-label="Validation issues">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-red-800">{data.issues.length} validation issue(s)</h2>
        {report && <Button type="button" variant="outline" onClick={() => report(data.issues)}><Download /> Error report</Button>}</div>
      <ul className="space-y-1 text-sm text-red-900">{data.issues.slice((issuePage - 1) * 12, issuePage * 12).map((issue, index) => <li key={index}>{issue.line ? 'Row ' + issue.line + ' · ' : ''}{issue.message}</li>)}</ul>
      {data.issues.length > 12 && <Pager page={issuePage} limit={12} total={data.issues.length} onChange={setIssuePage} />}
    </section>}
    {!!data.rows.length && <>
      <Table columns={['Row', 'Location', 'Room', 'Beds', 'Action']}>{data.rows.slice((page - 1) * 20, page * 20).map(row => <tr key={row.line}>
        <td>{row.line}</td><td>{[row.hostel, row.block, row.floor].filter(Boolean).join(' / ')}</td><td className="font-semibold">{row.number}</td><td title={row.labels.join(', ')}>{row.capacity}{row.labels.length ? ' · ' + row.labels.join(', ') : ''}</td><td>{row.action}</td>
      </tr>)}</Table>
      <Pager page={page} limit={20} total={data.rows.length} onChange={setPage} />
    </>}
  </div>
}

function useBulk(endpoint: 'generator' | 'imports') {
  const client = useQueryClient()
  const key = useRef('')
  const preview = useMutation({
    mutationFn: (input: unknown) => post<Preview>('/' + endpoint + '/preview', input),
    onSuccess: () => { key.current = crypto.randomUUID() },
  })
  const commit = useMutation({
    mutationFn: ({ input, token }: { input: unknown; token: string }) => post<{ id: string; summary: Summary }>('/' + endpoint + '/confirm', { input, token, key: key.current }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['inventory'] }) },
  })
  const progress = useInventory<{ phase: string; stagedBeds?: number; totalBeds?: number }>(
    commit.isPending ? '/' + endpoint + '/progress/' + key.current : undefined, 750,
  ).data
  const progressText = progress?.phase === 'WRITING' && progress.totalBeds
    ? 'Staged ' + progress.stagedBeds + ' of ' + progress.totalBeds + ' bed records. Changes are committed together.'
    : 'Revalidating inventory and committing changes…'
  return { preview, commit, progressText }
}

type FloorPattern = { blockId: string; label: string; level: string; prefix: string; suffix: string; start: string; digits: string; count: string; capacities: string; bedLabels: string }
const initialFloor = (): FloorPattern => ({ blockId: '', label: 'Ground', level: '0', prefix: 'G', suffix: '', start: '1', digits: '2', count: '10', capacities: '2', bedLabels: '' })

export function Generator() {
  const reduceMotion=useReducedMotion()
  const [step, setStep] = useState(0)
  const [hostel, setHostel] = useState('')
  const [hostelName, setHostelName] = useState('')
  const [hostelCode, setHostelCode] = useState('')
  const [blocks, setBlocks] = useState<{ id: string; label: string }[]>([])
  const [unblocked, setUnblocked] = useState(true)
  const [patterns, setPatterns] = useState<FloorPattern[]>([initialFloor()])
  const [check, setCheck] = useState(false)
  const [validation, setValidation] = useState('')
  const { preview, commit, progressText } = useBulk('generator')
  const stats = useInventory<Stats>('/stats').data
  const stages = ['Hostel and blocks', 'Floors', 'Room numbers', 'Room and bed counts', 'Preview', 'Confirm']
  const input = {
    hostelId: hostel,
    floors: patterns.map(floor => ({
      blockId: floor.blockId || null, label: floor.label, level: Number(floor.level), prefix: floor.prefix, suffix: floor.suffix,
      start: Number(floor.start), digits: Number(floor.digits), count: Number(floor.count),
      capacities: floor.capacities.split(',').map(value => Number(value.trim())),
      bedLabels: floor.bedLabels.trim() ? floor.bedLabels.split(',').map(value => value.trim()) : undefined,
    })),
  }

  function advance() {
    setValidation('')
    if (step === 0 && (!hostel || (!blocks.length && !unblocked))) {
      setValidation('Choose a hostel and at least one block or the unblocked area.')
      return
    }
    if (step === 1 && patterns.some(floor => !floor.label.trim() || (!unblocked && !floor.blockId))) {
      setValidation('Each floor needs a label and a location.')
      return
    }
    if (step === 3) {
      preview.mutate(input, { onSuccess: () => setStep(4) })
      return
    }
    setStep(step + 1)
  }

  function field(index: number, label: string, key: keyof FloorPattern, type = 'text', hint?: string) {
    return <Field label={label} hint={hint}><Input type={type} value={patterns[index][key]} onChange={event => setPatterns(floors => floors.map((floor, i) => i === index ? { ...floor, [key]: event.target.value } : floor))} /></Field>
  }

  const projectedRooms=step>=2?patterns.reduce((total,floor)=>total+Math.max(0,Number(floor.count)||0),0):0
  const projectedBeds=step>=3?patterns.reduce((total,floor)=>{
    const count=Math.max(0,Number(floor.count)||0)
    const capacities=floor.capacities.split(',').map(value=>Number(value.trim())).filter(value=>Number.isFinite(value)&&value>0)
    if(!capacities.length)return total
    const cycles=Math.floor(count/capacities.length),remainder=count%capacities.length
    return total+cycles*capacities.reduce((sum,value)=>sum+value,0)+capacities.slice(0,remainder).reduce((sum,value)=>sum+value,0)
  },0):0
  const floorsReady=!!hostel&&patterns.length>0&&patterns.every(floor=>!!floor.label.trim()&&(unblocked||!!floor.blockId))
  const numberingReady=patterns.every(floor=>Number.isInteger(Number(floor.start))&&Number(floor.start)>0&&Number.isInteger(Number(floor.digits))&&Number(floor.digits)>0)
  const capacityReady=patterns.every(floor=>floor.capacities.split(',').every(value=>Number.isInteger(Number(value.trim()))&&Number(value.trim())>0))
  const ready=[!!hostel&&(blocks.length>0||unblocked),floorsReady,numberingReady,capacityReady]
  const progress=Math.round((step+1)/stages.length*100)
  const firstFloor=patterns[0]
  const sampleRoom=hostel&&firstFloor?`${hostelCode||hostelName||'HOSTEL'}${firstFloor.blockId?` · ${blocks.find(block=>block.id===firstFloor.blockId)?.label??'Block'}`:''} · ${firstFloor.label||'Floor'} · ${firstFloor.prefix}${String(Math.max(0,Number(firstFloor.start)||0)).padStart(Math.max(1,Number(firstFloor.digits)||1),'0')}${firstFloor.suffix}`:null
  const duplicateCount=preview.data?.issues.filter(issue=>/duplicate|conflict|already exists|collision/i.test(issue.message)).length??null
  const collisionCount=duplicateCount

  const statsHostels=stats?.hostels??[]
  const roomsExisting=statsHostels.reduce((sum,item)=>sum+item.rooms,0)
  const conflictFree=preview.data?preview.data.issues.length===0:false
  const validationPercent=preview.data?(conflictFree?100:Math.max(0,100-Math.round(preview.data.issues.length/Math.max(1,preview.data.rows.length)*100))):0
  const stepChecks=[ready[0],ready[1]&&step>=1,ready[2]&&step>=2,ready[3]&&step>=3]
  const kpis=[
    {label:'Target hostel',value:hostel?(hostelCode||hostelName||'Selected'):'Unassigned',detail:`${statsHostels.length} hostels available`,Icon:Building2},
    {label:'Blocks & floors',value:`${blocks.length} / ${hostel?patterns.length:0}`,detail:`${unblocked?'No-block floors included':'No-block floors excluded'}`,Icon:Layers},
    {label:'Projected rooms',value:projectedRooms,detail:'Batch room generation',Icon:DoorOpen},
    {label:'Projected beds',value:projectedBeds,detail:'Ready to commit',Icon:BedDouble},
  ]
  return <>
    <Heading title="Bulk room generator" description="Configure floors and numbering, validate the records, then commit the inventory together." back={root} />
    <Menu />
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{kpis.map((item,index)=><motion.article key={item.label} initial={reduceMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion?0:.28,delay:reduceMotion?0:index*.04}} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><item.Icon className="h-4 w-4 text-indigo-500"/><p className="mt-3 text-xs text-slate-500">{item.label}</p><p className="mt-1 truncate text-xl font-semibold tabular-nums">{typeof item.value==='number'?item.value.toLocaleString('en-IN'):item.value}</p><p className="mt-1 text-[11px] leading-4 text-slate-500">{item.detail}</p></motion.article>)}</div>
        <section className="space-y-5 rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{stages[step]}</h2><p className="mt-1 text-sm text-slate-500">Set up one part of the batch, then continue when it is ready.</p></div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">Step {step+1} of 6</span></div>
          <ol className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-2" aria-label="Generation steps">{stages.map((stage,index)=><li key={stage}><button type="button" aria-current={step===index?'step':undefined} onClick={()=>{if(index<step){setCheck(false);preview.reset();commit.reset();setValidation('');setStep(index)}}} disabled={index>step||preview.isPending||commit.isPending||!!commit.data} className={'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors '+(step===index?'bg-slate-900 text-white':index<step?'bg-emerald-50 text-emerald-700':'text-slate-500')}>{index<step&&<Check size={13}/>}<span className="hidden xl:inline">{index+1}. </span>{stage}</button></li>)}</ol>
          {step === 0 && <div className="space-y-4"><div className="grid gap-4 md:grid-cols-2"><Picker resource="hostels" label="Hostel" value={hostel} onChange={(value,item) => { setHostel(value);setHostelName(item?.name??'');setHostelCode(item?.code??'');setBlocks([]);setPatterns([initialFloor()]);setUnblocked(true);preview.reset();commit.reset() }} /><div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4"><Picker resource="blocks" label="Add a block to this operation" filters={{ hostelId: hostel }} value="" onChange={(value,item) => { if (item && !blocks.some(block => block.id === value)) setBlocks([...blocks, { id: value, label: itemName(item) }]) }} disabled={!hostel} /><p className="mt-2 text-xs text-slate-500">Choose one or more blocks for this room batch.</p></div></div>
            <label className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-white p-4 text-sm"><input className="mt-0.5 size-4 accent-indigo-600" type="checkbox" checked={unblocked} onChange={event => setUnblocked(event.target.checked)} /><span><span className="block font-medium">Include floors without a block</span><span className="mt-1 block text-xs text-slate-500">Keep no-block hostels and floors in the generation scope.</span></span></label>
            {!!blocks.length&&<div className="flex flex-wrap gap-2">{blocks.map(block=><button type="button" key={block.id} onClick={()=>{setBlocks(values=>values.filter(value=>block.id!==value.id));setPatterns(values=>values.map(value=>value.blockId===block.id?{...value,blockId:''}:value))}} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700">{block.label}<span aria-hidden="true">×</span></button>)}</div>}
          </div>}
          {step >= 1 && step <= 3 && <div className="space-y-3">{patterns.map((floor,index)=><fieldset key={index} className="grid gap-3 rounded-2xl border border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-2 lg:grid-cols-3"><legend className="px-1 text-sm font-semibold">{step===1?'Floor '+(index+1):floor.label+' · '+(blocks.find(block=>block.id===floor.blockId)?.label??'No block')}</legend>
            {step===1&&<><Field label="Block"><select className={selectClass+' rounded-xl bg-white'} value={floor.blockId} onChange={event=>setPatterns(values=>values.map((entry,i)=>i===index?{...entry,blockId:event.target.value}:entry))}><option value="">{unblocked?'No block':'Select a block'}</option>{blocks.map(block=><option key={block.id} value={block.id}>{block.label}</option>)}</select></Field>{field(index,'Floor label','label')}{field(index,'Floor level','level','number')}{patterns.length>1&&<Button type="button" variant="ghost" onClick={()=>setPatterns(values=>values.filter((_,i)=>i!==index))}><Trash2/>Remove floor</Button>}</>}
            {step===2&&<>{field(index,'Prefix','prefix')}{field(index,'Suffix','suffix')}{field(index,'Starting value','start','number')}{field(index,'Minimum digits','digits','number')}</>}
            {step===3&&<>{field(index,'Room count','count','number')}{field(index,'Capacity pattern','capacities','text','Comma-separated. The pattern repeats for each room.')}{field(index,'Custom bed labels','bedLabels','text','Optional comma-separated labels, ordered by bed position.')}</>}
          </fieldset>)}{step===1&&<Button type="button" variant="outline" className="rounded-full" disabled={patterns.length>=50} onClick={()=>setPatterns(values=>[...values,{...initialFloor(),label:'',level:String(values.length),blockId:unblocked?'':blocks[0]?.id??''}])}><Plus/>Add a floor</Button>}</div>}
          {step===4&&preview.data&&<Review key={preview.data.token} data={preview.data} />}
          {step===5&&preview.data&&<><Totals summary={preview.data.summary}/><label className="flex gap-3 rounded-2xl bg-slate-50 p-4 text-sm"><input className="mt-0.5 size-4 accent-indigo-600" type="checkbox" checked={check} onChange={event=>setCheck(event.target.checked)}/>I reviewed the generated rooms and beds.</label></>}
          {commit.isPending&&<p role="status" className="rounded-2xl bg-indigo-50 p-3 text-sm text-indigo-900">{progressText}</p>}
          {commit.data&&<p className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">Created {commit.data.summary.rooms} rooms and {commit.data.summary.beds} beds.</p>}
          {(validation||preview.error||commit.error)&&<ErrorState message={validation||preview.error?.message||commit.error?.message||'Operation failed.'}/>}
          <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">{step>0&&!commit.data?<Button className="rounded-full border-slate-200" variant="outline" type="button" disabled={preview.isPending||commit.isPending} onClick={()=>{setCheck(false);preview.reset();commit.reset();setValidation('');setStep(step===5?3:step-1)}}>← Back</Button>:<span/>}
            {step<5&&<Button type="button" className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-medium hover:bg-slate-800" disabled={preview.isPending||(step===4&&!!preview.data?.issues.length)} onClick={advance}>{preview.isPending?'Validating…':step===3?'Validate and preview':'Continue →'}</Button>}
            {step===5&&<Button type="button" className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-medium hover:bg-slate-800" disabled={!check||commit.isPending||!!commit.data} onClick={()=>{if(preview.data)commit.mutate({input,token:preview.data.token})}}>Confirm generation</Button>}
          </div>
        </section>
        <section className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md"><div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white/90 p-4"><div className="min-w-0"><h2 className="text-sm font-semibold">Live generation preview</h2><p className="mt-1 truncate text-xs text-slate-500">{sampleRoom ? `Sample: ${sampleRoom}${step>=3 ? ` (${firstFloor.capacities.split(',')[0]?.trim()||2} beds)` : ''}` : 'Select a hostel to preview room codes'}</p></div><div className="flex flex-wrap items-center gap-2"><span className={'rounded-full px-3 py-1.5 text-xs font-medium '+(collisionCount===null?'bg-slate-100 text-slate-500':collisionCount===0?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-800')}>{collisionCount===null?'Numbering not checked':`${collisionCount} numbering collisions`}</span><Link to="/admin/hostels/import" className="text-xs font-medium text-blue-700 hover:underline">Switch to CSV/XLSX import ↗</Link></div></div></section>
      </div>
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <section className="rounded-3xl border border-white bg-white/95 p-6"><h2 className="font-semibold">Generator progress</h2><p className="mt-1 text-sm text-slate-500">Step-by-step inventory validation</p><div className="mt-5 h-7 overflow-hidden rounded-xl bg-slate-100 p-1"><motion.div initial={false} animate={{width:`${progress}%`}} transition={{duration:reduceMotion?0:.25}} className="h-full rounded-lg bg-indigo-500" style={{backgroundImage:'repeating-linear-gradient(135deg,rgba(255,255,255,.22) 0px,rgba(255,255,255,.22) 5px,transparent 5px,transparent 10px)'}}/></div><p className="mt-2 text-xs font-medium text-slate-600">Step {step+1} of 6 · {progress}%</p><ul className="mt-5 space-y-3">{['Hostel & blocks','Floor range','Room numbering','Bed capacity split'].map((label,index)=><li key={label} className="flex items-center gap-2 text-sm"><span className={'grid size-5 place-items-center rounded-full '+(stepChecks[index]?'bg-emerald-100 text-emerald-700':'bg-slate-100 text-slate-400')}>{stepChecks[index]?<Check size={13}/>:<span className="size-1.5 rounded-full bg-current"/>}</span><span className={stepChecks[index]?'text-slate-800':'text-slate-500'}>{label}</span></li>)}</ul><Link to="/admin/hostels/imports" className="mt-5 block rounded-full border border-slate-200 bg-white py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50">View import history</Link></section>
        <section className="rounded-3xl border border-white bg-white/95 p-6"><h2 className="font-semibold">Validation health</h2><p className="mt-1 text-sm text-slate-500">Duplicate room & block conflict check</p><BatchGauge percent={validationPercent} reduceMotion={!!reduceMotion}/><p className="-mt-1 text-center text-xs font-medium text-slate-600">{preview.data?(conflictFree?'Conflict-free batch':`${preview.data.issues.length} validation issue${preview.data.issues.length===1?'':'s'}`):'Run preview to validate this batch'}</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Existing rooms</p><p className="mt-1 text-lg font-semibold">{roomsExisting.toLocaleString('en-IN')}</p></div><div><p className="text-xs text-slate-500">Duplicate errors</p><p className="mt-1 text-lg font-semibold">{duplicateCount??'—'}</p></div></div></section>
      </aside>
    </div>
  </>
}
type Upload = { headers: string[]; rows: { line: number; values: string[] }[] }
const mappings = [
  ['hostel_code', 'hostelCode', true], ['hostel_name', 'hostelName', true], ['block_code', 'blockCode', false], ['floor_label', 'floorLabel', true],
  ['room_number', 'roomNumber', true], ['bed_capacity', 'capacity', true], ['room_type', 'roomType', true], ['operational_status', 'status', true],
  ['floor_level', 'level', false], ['bed_labels', 'bedLabels', false],
] as const

export function Importer() {
  const reduceMotion = useReducedMotion() ?? false
  const fileInput = useRef<HTMLInputElement>(null)
  const { preview, commit, progressText } = useBulk('imports')
  const [institute, setInstitute] = useState('')
  const [mode, setMode] = useState('CREATE')
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState('')
  const [templateDownloaded, setTemplateDownloaded] = useState(false)
  const reset = () => { preview.reset(); commit.reset(); setChecked(false); setError('') }
  const institutes = useInventory<Institute[]>('/institutes').data ?? []
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const extension = file.name.split('.').at(-1)?.toLowerCase()
      if (extension !== 'csv' && extension !== 'xlsx') throw new Error('Choose a CSV or XLSX file.')
      if (file.size > 1024 * 1024 || !file.size) throw new Error('Choose a file between 1 byte and 1 MiB.')
      return authorized<Upload>(inventory + '/imports/file', { method: 'POST', headers: { 'Content-Type': fileTypes[extension] }, body: file })
    },
    onSuccess: result => setMapping(Object.fromEntries(mappings.map(([field]) => {
      const index = result.headers.findIndex(header => header.toLowerCase() === field)
      return [field, index < 0 ? '' : String(index)]
    }))),
  })
  const canPreview = !!institute && mappings.every(([field, , required]) => !required || mapping[field])
  const rows = upload.data?.rows.map(({ line, values }) => {
    const row: Record<string, unknown> = { line }
    for (const [field, key] of mappings) {
      const index = mapping[field]
      const value = index ? values[Number(index)]?.trim() ?? '' : ''
      if (key === 'level') { if (value) row[key] = Number(value); continue }
      if (key === 'bedLabels') { if (value) row[key] = value.split('|').map(label => label.trim()); continue }
      row[key] = key === 'status' ? value.toUpperCase().replace(/\s+/g, '_') : value
    }
    return row
  }) ?? []
  const input = { instituteId: institute, mode, rows }
  function saveDownload(path: string, name: string, body?: unknown) {
    void download(path, name, body).then(() => setTemplateDownloaded(true)).catch(err => setError(err instanceof Error ? err.message : 'Download failed.'))
  }
  const busy = upload.isPending || preview.isPending || commit.isPending
  const file = upload.variables
  const percent = preview.data ? 100 : upload.data ? 75 : institute && mode ? 50 : 25
  const selectedInstitute = institutes.find(item => item.id === institute)?.name ?? 'Not selected'
  const modeLabel = mode === 'CREATE' ? 'Create only' : mode === 'SKIP' ? 'Skip existing' : 'Update existing'
  const sizeLabel = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MiB`
  const preflight = [templateDownloaded, !!institute && !!mode, !!upload.data, !!preview.data]
  const kpis = [
    { label: 'Batch limit', value: '500', detail: 'Max rooms per upload', Icon: FileSpreadsheet },
    { label: 'Max file size', value: '1 MiB', detail: 'CSV or XLSX format', Icon: HardDrive },
    { label: 'Target institute', value: selectedInstitute, detail: 'Campus scope', Icon: Building2 },
    { label: 'Import mode', value: modeLabel, detail: 'Conflict rule', Icon: RefreshCw },
  ]
  function attachFile(file?: File) {
    if (!file) return
    reset()
    upload.reset()
    upload.mutate(file)
  }

  return <>
    <Heading title="Import inventory" description="Upload a single CSV or Excel sheet with up to 500 rooms, map the columns, and validate before importing." back={root} />
    <Menu />
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{kpis.map((item, index) => <motion.article key={item.label} initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28, delay: reduceMotion ? 0 : index * 0.04 }} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><item.Icon className="h-4 w-4 text-indigo-500" aria-hidden="true"/><p className="mt-3 text-xs text-slate-500">{item.label}</p><p className="mt-1 truncate text-lg font-semibold tabular-nums">{item.value}</p><p className="mt-1 text-[11px] leading-4 text-slate-500">{item.detail}</p></motion.article>)}</div>

        <motion.section initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.3 }} className="space-y-5 rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-semibold">Upload &amp; configure sheet</h2><p className="mt-1 text-sm text-slate-500">Download a sample template or attach your room inventory file.</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" className="min-h-9 rounded-full border-slate-200/80 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50" onClick={() => saveDownload('/imports/template/csv', 'campussync-inventory.csv')}><Download size={15}/>CSV template</Button><Button type="button" variant="outline" className="min-h-9 rounded-full border-slate-200/80 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50" onClick={() => saveDownload('/imports/template/xlsx', 'campussync-inventory.xlsx')}><Download size={15}/>Excel template</Button></div></div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">Institute<select aria-label="Institute" className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm font-normal focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-0" value={institute} onChange={event => { reset(); setInstitute(event.target.value) }}><option value="">Select institute</option>{institutes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="block text-sm font-medium">Import mode<select className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm font-normal focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-0" value={mode} onChange={event => { reset(); setMode(event.target.value) }} disabled={busy}><option value="CREATE">Create new records only</option><option value="SKIP">Skip existing rooms</option><option value="UPDATE">Update existing room type and status</option></select></label>
          </div>

          <input ref={fileInput} type="file" accept=".csv,.xlsx" disabled={busy} className="sr-only" onChange={event => { attachFile(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
          <div role="button" tabIndex={busy ? -1 : 0} aria-disabled={busy} onKeyDown={event => { if (!busy && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); fileInput.current?.click() } }} onClick={() => { if (!busy) fileInput.current?.click() }} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!busy) attachFile(event.dataTransfer.files?.[0]) }} className="mt-5 flex cursor-pointer flex-col items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-6 transition-all hover:border-indigo-300 hover:bg-indigo-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:flex-row">
            <div className="flex min-w-0 items-center gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600"><UploadCloud size={22}/></span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{file ? file.name : 'Drop your CSV or Excel sheet here'}</span><span className="mt-1 block text-xs text-slate-500">{file ? `${sizeLabel(file.size)} · ${upload.data ? 'File attached' : upload.isPending ? 'Reading file…' : 'Select a file to retry'}` : 'CSV or XLSX, maximum 1 MiB · Up to 500 rooms'}</span></span></div>
            <span onClick={event => event.stopPropagation()}><Button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className="shrink-0 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800">{upload.data ? 'Replace file' : 'Choose file'}</Button></span>
          </div>
          {upload.isPending && <p role="status" className="text-sm text-slate-600">Reading file…</p>}
          {upload.data && <div className="space-y-4 border-t border-slate-100 pt-5">
            <div><h2 className="font-semibold">Map columns</h2><p className="mt-1 text-xs text-slate-500">Match each inventory field to a column in your sheet. Required fields are marked with an asterisk.</p></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{mappings.map(([field, , required]) => <Field key={field} label={field.replaceAll('_', ' ') + (required ? ' *' : '')}><select className={`${selectClass} rounded-2xl border-slate-200/80 bg-slate-50/70 px-4 py-3 focus:border-slate-900 focus:bg-white`} value={mapping[field] ?? ''} onChange={event => { reset(); setMapping(current => ({ ...current, [field]: event.target.value })) }} disabled={busy}><option value="">Unmapped</option>{upload.data?.headers.map((header, index) => <option key={index} value={index}>{header || 'Unnamed column'} · {index + 1}</option>)}</select></Field>)}</div>
            <Button type="button" disabled={!canPreview || busy} onClick={() => { reset(); const used = Object.values(mapping).filter(Boolean); if (new Set(used).size !== used.length) { setError('Use each source column at most once.'); return } preview.mutate(input) }} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800">{preview.isPending ? 'Validating…' : 'Validate and preview'}</Button>
          </div>}
          {preview.data && <Review key={preview.data.token} data={preview.data} report={issues => saveDownload('/imports/errors', 'campussync-import-errors.csv', issues)} />}
          {preview.data && !preview.data.issues.length && <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4"><label className="flex gap-2 text-sm"><input className="mt-0.5 size-4 accent-indigo-600" type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} disabled={busy || !!commit.data} /> I reviewed the import preview and approve the listed changes.</label><Button type="button" disabled={!checked || busy || !!commit.data} onClick={() => { if (preview.data) commit.mutate({ input, token: preview.data.token }) }} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800">Confirm import</Button></div>}
          {commit.isPending && <p role="status" className="rounded-2xl bg-indigo-50 p-3 text-sm text-indigo-900">{progressText}</p>}
          {commit.data && <div role="status" className="space-y-2"><p className="rounded-2xl bg-emerald-50 p-3 font-medium text-emerald-900">Import committed.</p><Totals summary={commit.data.summary} /></div>}
          {(error || upload.error || preview.error || commit.error) && <ErrorState message={error || upload.error?.message || preview.error?.message || commit.error?.message || 'Import failed.'} />}
        </motion.section>

        <section className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md"><h2 className="text-sm font-semibold">Expected spreadsheet columns</h2><p className="mt-1 text-xs text-slate-500">Include these headers in row 1 for automatic column mapping.</p><div className="mt-3 flex flex-wrap gap-2">{['hostel_code','hostel_name','block_code','floor_label','room_number','bed_capacity','room_type','operational_status','floor_level','bed_labels'].map(column => <code key={column} className="rounded-full border border-slate-200/70 bg-white/95 px-3 py-1 font-mono text-xs text-slate-700">{column}</code>)}</div></section>
      </div>

      <aside className="flex flex-col gap-5 lg:col-span-4">
        <section className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><h2 className="font-semibold">Import pipeline</h2><p className="mt-1 text-sm text-slate-500">Pre-flight validation steps</p><div className="mt-4 h-6 overflow-hidden rounded-xl bg-slate-100 p-1"><motion.div initial={false} animate={{ width: `${percent}%` }} transition={{ duration: reduceMotion ? 0 : 0.3 }} className="h-full rounded-lg bg-indigo-500" style={{ backgroundImage: 'repeating-linear-gradient(135deg,rgba(255,255,255,.24) 0px,rgba(255,255,255,.24) 5px,transparent 5px,transparent 10px)' }} /></div><p className="mt-2 text-xs font-medium text-slate-600">{percent}% · {preview.data ? 'Validation complete' : 'Setup in progress'}</p><ul className="mt-5 space-y-3">{['Download CSV/XLSX template','Select target institute & mode','Attach inventory spreadsheet','Map columns & validate rows'].map((label,index)=><li key={label} className="flex items-center gap-2.5 text-sm"><span className={'grid size-5 shrink-0 place-items-center rounded-full '+(preflight[index]?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-400')}>{preflight[index]?<Check size={13}/>:<span className="text-[10px]">{index+1}</span>}</span><span className={preflight[index]?'text-slate-800':'text-slate-500'}>{label}</span></li>)}</ul></section>
        <section className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Import readiness</h2><p className="mt-1 text-sm text-slate-500">Institute &amp; file validation status</p></div><Link aria-label="Import history" to="/admin/hostels/imports" className="grid size-9 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-sm text-slate-600 hover:bg-slate-50">↗</Link></div><ImportReadinessGauge percent={percent} reduceMotion={reduceMotion}/><div className="mt-2 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-slate-50/90 p-3.5"><p className="text-xs text-slate-500">File</p><p className="mt-1 truncate text-sm font-semibold">{upload.data && file ? `Ready · ${file.name.split('.').at(-1)?.toUpperCase()}` : 'None'}</p></div><div className="rounded-2xl bg-slate-50/90 p-3.5"><p className="text-xs text-slate-500">Limit</p><p className="mt-1 text-sm font-semibold">500 rooms</p></div></div></section>
      </aside>
    </div>
  </>
}

function ImportReadinessGauge({ percent, reduceMotion }: { percent: number; reduceMotion: boolean }) {
  const filled = Math.round(percent / 100 * 22)
  return <div className="relative mx-auto mt-5 w-full max-w-[250px]"><svg viewBox="0 0 240 145" className="w-full" role="img" aria-label={`Import readiness ${percent} percent`}><title>{percent}% import readiness</title>{Array.from({ length: 22 }, (_, index) => { const angle = Math.PI + Math.PI * index / 21; const x = 120 + 88 * Math.cos(angle); const y = 124 + 88 * Math.sin(angle); return <motion.line key={index} x1={x - 5 * Math.sin(angle)} y1={y + 5 * Math.cos(angle)} x2={x + 5 * Math.sin(angle)} y2={y - 5 * Math.cos(angle)} stroke={index < filled ? '#6366F1' : '#E2E8F0'} strokeWidth="7" strokeLinecap="round" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduceMotion ? 0 : .2, delay: reduceMotion ? 0 : index * .012 }} /> })}</svg><span className="absolute left-1/2 top-[40%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{percent}%</span></div>
}
