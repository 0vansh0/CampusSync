import { performance } from 'node:perf_hooks'
import { PrismaClient } from '@prisma/client'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../../apps/api/src/config/qa-safety.ts'

assertQaEnvironment()
const db = new PrismaClient()
await db.$connect()
try { await assertQaDatabaseIdentity(db) } finally { await db.$disconnect() }

const base = process.env.QA_API_ORIGIN
const origin = process.env.QA_APP_ORIGIN
const password = process.env.DEMO_PASSWORD
if (!base || !origin || !password) throw new Error('QA API origin or synthetic password is not configured.')
const samples = { login: [], profile: [], dashboard: [], logout: [] }
const failures = []
const percentile = (values, p) => { const sorted=[...values].sort((a,b)=>a-b); return sorted[Math.max(0,Math.ceil(sorted.length*p)-1)] }
const fmt = values => ({n:values.length,p50:percentile(values,.50).toFixed(1),p95:percentile(values,.95).toFixed(1),p99:percentile(values,.99).toFixed(1)})
async function request(path, options, bucket) {
  const start=performance.now()
  try {
    const response=await fetch(base+path,options)
    const ms=performance.now()-start
    if (bucket) samples[bucket].push(ms)
    if (!response.ok) { failures.push(`${bucket ?? path}: HTTP ${response.status}`); await response.arrayBuffer(); return {response,body:null} }
    const body=response.status===204?null:await response.json()
    return {response,body}
  } catch (error) { failures.push(`${bucket ?? path}: ${error instanceof Error?error.name:'network error'}`); return {response:null,body:null} }
}
const headers={'Origin':origin,'x-campus-request':'1','Content-Type':'application/json'}
const users=Array.from({length:10},(_,i)=>`student${String(i+1).padStart(4,'0')}@campussync.example`)
const start=performance.now()
const contexts=await Promise.all(users.map(async email=>{
  const {response,body}=await request('/api/auth/login',{method:'POST',headers,body:JSON.stringify({email,password})},'login')
  if (!response?.ok || !body?.accessToken) return {email,token:null,cookie:null}
  const setCookies=response.headers.getSetCookie?.() ?? []
  const raw=setCookies.find(value=>value.startsWith('campus_refresh='))
  return {email,token:body.accessToken,cookie:raw?.split(';')[0] ?? null}
}))
const active=contexts.filter(context=>context.token)
if (!active.length) throw new Error('No synthetic student session could be established; no read workload run.')
await Promise.all(Array.from({length:10},async()=>Promise.all(active.map(async context=>{
  const auth={...headers,Authorization:`Bearer ${context.token}`}
  await Promise.all([
    request('/api/profile',{headers:auth},'profile'),
    request('/api/student/dashboard',{headers:auth},'dashboard'),
  ])
}))))
await Promise.all(active.filter(context=>context.cookie).map(context=>request('/api/auth/logout',{method:'POST',headers:{...headers,Cookie:context.cookie}},'logout')))
const elapsed=(performance.now()-start)/1000
console.log(JSON.stringify({database:'verified isolated QA before request run',vus:active.length,cycles:10,readRequests:samples.profile.length+samples.dashboard.length,elapsedSeconds:elapsed.toFixed(2),readRps:((samples.profile.length+samples.dashboard.length)/elapsed).toFixed(2),latencyMs:{login:fmt(samples.login),profile:fmt(samples.profile),dashboard:fmt(samples.dashboard),logout:fmt(samples.logout)},failures:failures.length,failedResponses:failures},null,2))
