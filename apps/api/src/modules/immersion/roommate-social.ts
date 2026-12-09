import { Prisma } from '@prisma/client'
import { z } from 'zod'
import type { Db } from '../inventory/core.js'
import { problem } from './model.js'
import { requireAccommodationCategory } from './accommodation-eligibility.js'

const preferenceValuesSchema = z.object({
  sleepSchedule: z.enum(['EARLY','NIGHT_OWL','FLEXIBLE','NO_PREFERENCE']).nullable(),
  studyEnvironment: z.enum(['QUIET','SOCIAL','FLEXIBLE','NO_PREFERENCE']).nullable(),
  communication: z.enum(['HINDI','ENGLISH','BOTH','OTHER','NO_PREFERENCE']).nullable(),
  cleanliness: z.enum(['VERY_TIDY','NEAT','FLEXIBLE','NO_PREFERENCE']).nullable(),
  socialInteraction: z.enum(['QUIET','FRIENDLY','VERY_SOCIAL','FLEXIBLE','NO_PREFERENCE']).nullable(),
  roomTemperature: z.enum(['COOL','NEUTRAL','WARM','FLEXIBLE','NO_PREFERENCE']).nullable(),
}).strict()
export const roommatePreferenceInput = preferenceValuesSchema.extend({discoveryEnabled:z.boolean().default(false)}).strict()
export type RoommatePreferences = z.infer<typeof roommatePreferenceInput>

const weights = { sleepSchedule: .25, studyEnvironment: .25, cleanliness: .2, communication: .15, socialInteraction: .1, roomTemperature: .05 } as const
const flexible = new Set(['FLEXIBLE','NO_PREFERENCE'])
const labels: Record<string, string> = {
  EARLY:'early', NIGHT_OWL:'nightOwl', QUIET:'quiet', SOCIAL:'social', FRIENDLY:'friendly', VERY_SOCIAL:'verySocial',
  HINDI:'hindi', ENGLISH:'english', BOTH:'both', OTHER:'other', VERY_TIDY:'veryTidy', NEAT:'neat', COOL:'cool', NEUTRAL:'neutral', WARM:'warm',
}

/** Transparent deterministic comparison. Coverage excludes flexible/unknown dimensions. */
export function compatibility(a: Partial<RoommatePreferences>, b: Partial<RoommatePreferences>) {
  let applicableWeight = 0
  let weighted = 0
  const shared: Array<keyof typeof weights> = []
  const unknown: Array<keyof typeof weights> = []
  const dimensions = Object.keys(weights) as Array<keyof typeof weights>
  for (const key of dimensions) {
    const x = a[key], y = b[key]
    if (!x || !y || flexible.has(x) || flexible.has(y)) { unknown.push(key); continue }
    applicableWeight += weights[key]
    let value = x === y ? 1 : 0
    if (key === 'communication' && (x === 'BOTH' || y === 'BOTH') && x !== 'OTHER' && y !== 'OTHER') value = .75
    weighted += value * weights[key]
    if (value >= .75) shared.push(key)
  }
  const coverage = applicableWeight
  return {
    score: coverage >= .5 ? Math.round((weighted / applicableWeight) * 100) : null,
    coverage: Math.round(coverage * 100),
    shared: shared.map(key => ({ key, label: labels[String(a[key])] ?? String(a[key]).toLowerCase().replaceAll('_',' ') })),
    unknown,
    insufficient: coverage < .5,
  }
}
export function netPromoterScore(promoters:number,detractors:number,responses:number) {
  return responses ? Math.round((promoters-detractors)/responses*100) : null
}

const phaseEligibilityStates = ['ELIGIBLE','MANUALLY_APPROVED'] as const
async function studentForUser(db: Db, userId: string) {
  const student = await db.studentProfile.findUnique({ where: { userId }, select: {
    id:true, verification:true, academicStatus:true, accommodationCategory:true, batch:{select:{programme:{select:{instituteId:true}}}},
  } })
  if (!student) throw problem('A student profile is required for this action.', 404)
  if (student.verification !== 'VERIFIED' || student.academicStatus !== 'ACTIVE') throw problem('Verified, active academic status is required for roommate discovery.', 403)
  requireAccommodationCategory(student.accommodationCategory)
  return student
}
async function eligiblePhase(db: Db, studentId: string, phaseId?: string) {
  const phases = await db.phaseEligibility.findMany({ where: {
    studentId, state:{in:[...phaseEligibilityStates]}, ...(phaseId ? {phaseId}:{}),
    phase:{status:{notIn:['DRAFT','CANCELLED','ARCHIVED','COMPLETED']},event:{managed:true,releasedAt:{not:null},status:{notIn:['DRAFT','CANCELLED','ARCHIVED','COMPLETED']}}},
  }, select:{phaseId:true,phase:{select:{name:true,eventId:true,event:{select:{name:true}}}}}, orderBy:{phase:{accommodationStart:'asc'}}, take:50 })
  return phases
}
function safePreference(row: { sleepSchedule:string|null; studyEnvironment:string|null; communication:string|null; cleanliness:string|null; socialInteraction:string|null; roomTemperature:string|null }) {
  return preferenceValuesSchema.parse({ sleepSchedule:row.sleepSchedule, studyEnvironment:row.studyEnvironment, communication:row.communication, cleanliness:row.cleanliness, socialInteraction:row.socialInteraction, roomTemperature:row.roomTemperature })
}

export async function getRoommatePreferences(db: Db, userId: string) {
  const student = await db.studentProfile.findUnique({ where:{userId}, select:{id:true} })
  if (!student) throw problem('A student profile is required.',404)
  const profile = await db.roommatePreference.findUnique({where:{studentId:student.id}})
  return { preferences: profile ? { ...safePreference(profile), discoveryEnabled:profile.discoveryEnabled, updatedAt:profile.updatedAt } : {
    sleepSchedule:null,studyEnvironment:null,communication:null,cleanliness:null,socialInteraction:null,roomTemperature:null,discoveryEnabled:false,updatedAt:null,
  } }
}
export async function saveRoommatePreferences(db: Db, userId: string, input: RoommatePreferences) {
  const student = await db.studentProfile.findUnique({where:{userId},select:{id:true}})
  if (!student) throw problem('A student profile is required.',404)
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roommate-student:${student.id}`}))`
  const row = await db.roommatePreference.upsert({where:{studentId:student.id},create:{studentId:student.id,...input},update:input})
  if (!input.discoveryEnabled) {
    const pending = await db.roommateConnection.findMany({where:{status:'PENDING',OR:[{leftStudentId:student.id},{rightStudentId:student.id}]},select:{id:true,status:true}})
    const respondedAt = new Date()
    for (const connection of pending) {
      const changed = await db.roommateConnection.updateMany({where:{id:connection.id,status:'PENDING'},data:{status:'CANCELLED',respondedById:student.id,respondedAt}})
      if (changed.count) await db.roommateConnectionHistory.create({data:connectionHistory(connection.id,student.id,connection.status,'CANCELLED')})
    }
  }
  return { preferences:{...safePreference(row),discoveryEnabled:row.discoveryEnabled,updatedAt:row.updatedAt} }
}

export async function discoverRoommates(db: Db, userId: string, phaseId: string) {
  const self = await studentForUser(db,userId)
  const category = requireAccommodationCategory(self.accommodationCategory)
  const phase = (await eligiblePhase(db,self.id,phaseId))[0]
  if (!phase) throw problem('The selected phase is not eligible for this account.',403)
  const ownPreference = await db.roommatePreference.findUnique({where:{studentId:self.id}})
  if (!ownPreference?.discoveryEnabled) throw problem('Enable roommate discovery consent before viewing recommendations.',403)
  const eligible = await db.phaseEligibility.findMany({where:{phaseId,state:{in:[...phaseEligibilityStates]},student:{verification:'VERIFIED',academicStatus:'ACTIVE',accommodationCategory:{equals:category,mode:'insensitive'},batch:{programme:{instituteId:self.batch.programme.instituteId}},roommatePreference:{is:{discoveryEnabled:true}}}},select:{studentId:true},take:500})
  const ids = eligible.map(row=>row.studentId).filter(id=>id!==self.id)
  if (!ids.length) return { phase:{id:phase.phaseId,name:phase.phase.name,eventName:phase.phase.event.name},items:[] }
  const blocked = await db.roommateBlock.findMany({where:{OR:[{blockerId:self.id,blockedId:{in:ids}},{blockedId:self.id,blockerId:{in:ids}}]},select:{blockerId:true,blockedId:true}})
  const blockedIds = new Set(blocked.flatMap(row=>[row.blockerId,row.blockedId]))
  const candidates = await db.studentProfile.findMany({where:{id:{in:ids.filter(id=>!blockedIds.has(id))}},select:{id:true,user:{select:{name:true}},roommatePreference:{select:{sleepSchedule:true,studyEnvironment:true,communication:true,cleanliness:true,socialInteraction:true,roomTemperature:true}}},orderBy:{id:'asc'},take:100})
  const own = safePreference(ownPreference)
  const items = candidates.filter(item=>item.roommatePreference).map(item=>{
    const result=compatibility(own,safePreference(item.roommatePreference!))
    return {studentId:item.id,displayName:item.user.name,score:result.score,coverage:result.coverage,insufficient:result.insufficient,sharedPreferences:result.shared,unknownDimensions:result.unknown}
  }).sort((a,b)=>(b.score??-1)-(a.score??-1)||a.studentId.localeCompare(b.studentId)).slice(0,20)
  return {phase:{id:phase.phaseId,name:phase.phase.name,eventName:phase.phase.event.name},items}
}

async function assertPairAllowed(db: Db, userId: string, otherStudentId: string, phaseId: string) {
  const self=await studentForUser(db,userId)
  if (self.id===otherStudentId) throw problem('You cannot connect with your own account.',400)
  const selfPhase=(await eligiblePhase(db,self.id,phaseId))[0]
  const other=await db.studentProfile.findUnique({where:{id:otherStudentId},select:{id:true,verification:true,academicStatus:true,accommodationCategory:true,batch:{select:{programme:{select:{instituteId:true}}}},phaseEligibility:{where:{phaseId,state:{in:[...phaseEligibilityStates]}},select:{phaseId:true}},roommatePreference:{select:{discoveryEnabled:true}}}})
  if (!selfPhase || !other || other.verification!=='VERIFIED' || other.academicStatus!=='ACTIVE'||requireAccommodationCategory(other.accommodationCategory)!==requireAccommodationCategory(self.accommodationCategory)||other.batch.programme.instituteId!==self.batch.programme.instituteId||!other.phaseEligibility.length||!other.roommatePreference?.discoveryEnabled) throw problem('This student is not available for a connection in that phase.',404)
  if (!(await db.roommatePreference.findFirst({where:{studentId:self.id,discoveryEnabled:true}}))) throw problem('Enable discovery consent before sending connection requests.',403)
  if (await db.roommateBlock.findFirst({where:{OR:[{blockerId:self.id,blockedId:other.id},{blockerId:other.id,blockedId:self.id}]}})) throw problem('This connection is unavailable.',404)
  return {selfId:self.id,otherId:other.id}
}
const pairKey=(a:string,b:string)=>a.localeCompare(b)<0?[a,b]:[b,a]
const connectionHistory=(connectionId:string,actorStudentId:string,fromStatus:string|null,toStatus:string)=>({connectionId,actorStudentId,fromStatus,toStatus})
export async function requestRoommateConnection(db:Db,userId:string,otherId:string,phaseId:string) {
  const self=await db.studentProfile.findUnique({where:{userId},select:{id:true}})
  if(!self) throw problem('A student profile is required.',404)
  const [first,second]=pairKey(self.id,otherId)
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roommate-student:${first}`}))`
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roommate-student:${second}`}))`
  const {selfId,otherId:target}=await assertPairAllowed(db,userId,otherId,phaseId)
  const [leftStudentId,rightStudentId]=pairKey(selfId,target)
  const where={phaseId_leftStudentId_rightStudentId:{phaseId,leftStudentId,rightStudentId}}
  const prior=await db.roommateConnection.findUnique({where})
  if (prior && ['PENDING','ACCEPTED','BLOCKED'].includes(prior.status)) throw problem('A connection request already exists or this pair is unavailable.',409)
  const row=prior ? await db.roommateConnection.update({where:{id:prior.id},data:{requestedById:selfId,status:'PENDING',respondedById:null,respondedAt:null}})
    : await db.roommateConnection.create({data:{phaseId,leftStudentId,rightStudentId,requestedById:selfId,status:'PENDING'}})
  await db.roommateConnectionHistory.create({data:connectionHistory(row.id,selfId,prior?.status??null,'PENDING')})
  const targetUser=await db.studentProfile.findUnique({where:{id:target},select:{userId:true}})
  const phaseEvent=await db.immersionPhase.findUnique({where:{id:phaseId},select:{eventId:true}})
  if(targetUser&&phaseEvent) await db.notification.createMany({skipDuplicates:true,data:[{eventId:phaseEvent.eventId,userId:targetUser.userId,key:`roommate-request:${row.id}:${row.updatedAt.getTime()}`,title:'Roommate connection request',body:'A student has requested a roommate connection. Sign in to review the request.'}]})
  return {id:row.id,status:row.status,createdAt:row.createdAt}
}
export async function listRoommateConnections(db:Db,userId:string) {
  const student=await db.studentProfile.findUnique({where:{userId},select:{id:true}})
  if (!student) throw problem('A student profile is required.',404)
  const rows=await db.roommateConnection.findMany({where:{OR:[{leftStudentId:student.id},{rightStudentId:student.id}]},include:{phase:{select:{name:true,event:{select:{name:true}}}},leftStudent:{select:{id:true,user:{select:{name:true}}}},rightStudent:{select:{id:true,user:{select:{name:true}}}}},orderBy:{updatedAt:'desc'},take:100})
  return {items:rows.map(row=>({id:row.id,status:row.status,requestedByMe:row.requestedById===student.id,updatedAt:row.updatedAt,phase:row.phase.name,eventName:row.phase.event.name,other:row.leftStudent.id===student.id?row.rightStudent.user.name:row.leftStudent.user.name}))}
}
export async function respondRoommateConnection(db:Db,userId:string,connectionId:string,action:'ACCEPT'|'DECLINE'|'CANCEL'|'REMOVE') {
  const student=await db.studentProfile.findUnique({where:{userId},select:{id:true}})
  const row=student?await db.roommateConnection.findFirst({where:{id:connectionId,OR:[{leftStudentId:student.id},{rightStudentId:student.id}]}}):null
  if (!student||!row) throw problem('Connection request not found.',404)
  let status:string
  if (action==='ACCEPT'||action==='DECLINE') {
    if (row.status!=='PENDING'||row.requestedById===student.id) throw problem('Only the other student can respond to a pending request.',403)
    status=action==='ACCEPT'?'ACCEPTED':'DECLINED'
  } else if (action==='CANCEL') {
    if (row.status!=='PENDING'||row.requestedById!==student.id) throw problem('Only the requester can cancel a pending request.',403)
    status='CANCELLED'
  } else {
    if (row.status!=='ACCEPTED') throw problem('Only an accepted connection can be removed.',409)
    status='REMOVED'
  }
  const updated=await db.roommateConnection.updateMany({where:{id:row.id,status:row.status},data:{status,respondedById:student.id,respondedAt:new Date()}})
  if (!updated.count) throw problem('The connection changed. Refresh and try again.',409)
  await db.roommateConnectionHistory.create({data:connectionHistory(row.id,student.id,row.status,status)})
  if(row.requestedById!==student.id&&(action==='ACCEPT'||action==='DECLINE')) {
    const requester=await db.studentProfile.findUnique({where:{id:row.requestedById},select:{userId:true}})
    const phaseEvent=await db.immersionPhase.findUnique({where:{id:row.phaseId},select:{eventId:true}})
    if(requester&&phaseEvent) await db.notification.createMany({skipDuplicates:true,data:[{eventId:phaseEvent.eventId,userId:requester.userId,key:`roommate-response:${row.id}:${status}`,title:'Roommate connection updated',body:status==='ACCEPTED'?'Your roommate connection request was accepted.':'Your roommate connection request was declined.'}]})
  }
  return {id:row.id,status}
}
export async function blockRoommate(db:Db,userId:string,otherId:string,phaseId:string) {
  const own=await db.studentProfile.findUnique({where:{userId},select:{id:true}})
  if(!own) throw problem('A student profile is required.',404)
  const [first,second]=pairKey(own.id,otherId)
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roommate-student:${first}`}))`
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roommate-student:${second}`}))`
  const {selfId}=await assertPairAllowed(db,userId,otherId,phaseId)
  const self={id:selfId}
  await db.roommateBlock.upsert({where:{blockerId_blockedId:{blockerId:self.id,blockedId:otherId}},create:{blockerId:self.id,blockedId:otherId},update:{}})
  const [leftStudentId,rightStudentId]=pairKey(self.id,otherId)
  const active = await db.roommateConnection.findMany({where:{leftStudentId,rightStudentId,status:{in:['PENDING','ACCEPTED']}},select:{id:true,status:true}})
  const respondedAt=new Date()
  for (const connection of active) {
    const changed=await db.roommateConnection.updateMany({where:{id:connection.id,status:connection.status},data:{status:'BLOCKED',respondedById:self.id,respondedAt}})
    if (changed.count) await db.roommateConnectionHistory.create({data:connectionHistory(connection.id,self.id,connection.status,'BLOCKED')})
  }
  return {blocked:true}
}
export async function reportRoommate(db:Db,userId:string,otherId:string,phaseId:string,input:{category:string;details?:string}) {
  const own=await db.studentProfile.findUnique({where:{userId},select:{id:true}})
  if(!own) throw problem('A student profile is required.',404)
  const [first,second]=pairKey(own.id,otherId)
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roommate-student:${first}`}))`
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roommate-student:${second}`}))`
  const {selfId,otherId:subjectId}=await assertPairAllowed(db,userId,otherId,phaseId)
  const self={id:selfId}
  const prior=await db.roommateReport.count({where:{reporterId:self.id,subjectId,createdAt:{gte:new Date(Date.now()-24*60*60*1000)}}})
  if(prior>=3) throw problem('Report limit reached. Contact student support for further assistance.',429)
  const report=await db.roommateReport.create({data:{reporterId:self.id,subjectId,category:input.category,details:input.details?.trim()||null}})
  return {id:report.id,status:report.status,createdAt:report.createdAt}
}

const ratingSchema=z.number().int().min(1).max(5).nullable().optional()
export const feedbackInput=z.object({onlineBooking:ratingSchema,checkIn:ratingSchema,cleanliness:ratingSchema,roomFacilities:ratingSchema,utilities:ratingSchema,staffAssistance:ratingSchema,issueResolution:ratingSchema,overallExperience:ratingSchema,
  notApplicable:z.array(z.enum(['onlineBooking','checkIn','cleanliness','roomFacilities','utilities','staffAssistance','issueResolution','overallExperience'])).max(8).default([]),
  recommendation:z.number().int().min(0).max(10).nullable().optional(),comments:z.string().trim().max(2000).nullable().optional(),
}).strict().superRefine((value,ctx)=>{
  for(const key of value.notApplicable) if(value[key]!==undefined&&value[key]!==null) ctx.addIssue({code:'custom',path:[key],message:'Choose either a rating or not applicable for each category.'})
})
export type FeedbackInput=z.infer<typeof feedbackInput>
const completedStayWhere=(userId:string):Prisma.StudentBookingWhereInput=>({student:{userId},status:'CONFIRMED',admission:{is:{checkedInAt:{not:null},checkout:{isNot:null}}},checkoutRecords:{some:{}},phaseId:{not:null}})
export async function listFeedbackStays(db:Db,userId:string) {
  const stays=await db.studentBooking.findMany({where:completedStayWhere(userId),orderBy:{endsAt:'desc'},take:50,select:{id:true,reference:true,startsAt:true,endsAt:true,phase:{select:{name:true,event:{select:{name:true}}}},bed:{select:{room:{select:{floor:{select:{hostel:{select:{name:true}}}}}}}},stayFeedback:{select:{id:true,submittedAt:true,updatedAt:true,onlineBooking:true,checkIn:true,cleanliness:true,roomFacilities:true,utilities:true,staffAssistance:true,issueResolution:true,overallExperience:true,notApplicable:true,recommendation:true,comments:true}}}})
  return {items:stays.map(row=>({bookingId:row.id,reference:row.reference,startsAt:row.startsAt,endsAt:row.endsAt,phase:row.phase?.name??null,event:row.phase?.event.name??null,hostel:row.bed.room.floor.hostel.name,feedback:row.stayFeedback}))}
}
export async function submitStayFeedback(db:Db,userId:string,bookingId:string,input:FeedbackInput) {
  const booking=await db.studentBooking.findFirst({where:{id:bookingId,...completedStayWhere(userId)},select:{id:true,studentId:true,phaseId:true,bed:{select:{room:{select:{floor:{select:{hostelId:true,hostel:{select:{instituteId:true}}}}}}}}}})
  if(!booking?.phaseId) throw problem('Feedback is available only after staff confirms physical checkout for your stay.',403)
  if(!Object.entries(input).some(([key,value])=>key!=='notApplicable'&&value!==null&&value!==undefined&&value!=='')) throw problem('Add at least one rating, recommendation response or comment before submitting.',400)
  const prior=await db.stayFeedback.findUnique({where:{bookingId}})
  const data={...input,comments:input.comments||null,studentId:booking.studentId,phaseId:booking.phaseId,hostelId:booking.bed.room.floor.hostelId,instituteId:booking.bed.room.floor.hostel.instituteId}
  const row=prior ? await db.stayFeedback.update({where:{id:prior.id,studentId:booking.studentId},data}) : await db.stayFeedback.create({data:{bookingId,...data}})
  return {id:row.id,submittedAt:row.submittedAt,updatedAt:row.updatedAt}
}
export async function feedbackSummary(db:Db,query:{phaseId?:string;hostelId?:string}) {
  const stayWhere:Prisma.StudentBookingWhereInput={status:'CONFIRMED',phaseId:query.phaseId??{not:null},...(query.hostelId?{bed:{room:{floor:{hostelId:query.hostelId}}}}:{}),admission:{is:{checkedInAt:{not:null},checkout:{isNot:null}}},checkoutRecords:{some:{}}}
  const feedbackWhere:Prisma.StayFeedbackWhereInput={...(query.phaseId?{phaseId:query.phaseId}:{}),...(query.hostelId?{hostelId:query.hostelId}:{})}
  const [eligibleStays,aggregate,responses,promoters,detractors]=await Promise.all([
    db.studentBooking.count({where:stayWhere}),
    db.stayFeedback.aggregate({where:feedbackWhere,_count:{_all:true,onlineBooking:true,checkIn:true,cleanliness:true,roomFacilities:true,utilities:true,staffAssistance:true,issueResolution:true,overallExperience:true,recommendation:true},_avg:{onlineBooking:true,checkIn:true,cleanliness:true,roomFacilities:true,utilities:true,staffAssistance:true,issueResolution:true,overallExperience:true}}),
    db.stayFeedback.count({where:{...feedbackWhere,recommendation:{not:null}}}),
    db.stayFeedback.count({where:{...feedbackWhere,recommendation:{gte:9}}}),
    db.stayFeedback.count({where:{...feedbackWhere,recommendation:{lte:6}}}),
  ])
  const n=aggregate._count._all
  if(n<5) return {suppressed:true,minimumResponses:5,eligibleStays:null,responseCount:null,responseRate:null,categoryRatings:null,nps:null}
  const fields=['onlineBooking','checkIn','cleanliness','roomFacilities','utilities','staffAssistance','issueResolution','overallExperience'] as const
  const categoryRatings=Object.fromEntries(fields.map(key=>[key,{average:aggregate._avg[key],responses:aggregate._count[key]}]))
  return {suppressed:false,minimumResponses:5,eligibleStays,responseCount:n,responseRate:eligibleStays?Math.round(n/eligibleStays*1000)/10:null,categoryRatings,nps:netPromoterScore(promoters,detractors,responses),recommendationResponses:responses}
}
export async function feedbackComments(db:Db,query:{phaseId?:string;hostelId?:string;page:number;limit:number}) {
  return db.stayFeedback.findMany({where:{comments:{not:null},...(query.phaseId?{phaseId:query.phaseId}:{}),...(query.hostelId?{hostelId:query.hostelId}:{})},orderBy:{submittedAt:'desc'},skip:(query.page-1)*query.limit,take:query.limit,select:{id:true,comments:true,submittedAt:true,phase:{select:{name:true,event:{select:{name:true}}}},hostel:{select:{name:true}}}})
}
