import { describe, expect, it } from 'vitest'
import { compatibility, feedbackInput, netPromoterScore, roommatePreferenceInput } from '../apps/api/src/modules/immersion/roommate-social.js'

const prefs=(values:Record<string,string|null>)=>roommatePreferenceInput.parse({sleepSchedule:null,studyEnvironment:null,communication:null,cleanliness:null,socialInteraction:null,roomTemperature:null,discoveryEnabled:true,...values})

describe('optional roommate preference matching',()=>{
  it('is deterministic and explains exact matches',()=>{
    const one=prefs({sleepSchedule:'EARLY',studyEnvironment:'QUIET',cleanliness:'NEAT'})
    const result=compatibility(one,one)
    expect(compatibility(one,one)).toEqual(result)
    expect(result.score).toBe(100)
    expect(result.shared.map(item=>item.key)).toEqual(['sleepSchedule','studyEnvironment','cleanliness'])
  })
  it('normalizes only applicable weights and hides scores below 50 percent coverage',()=>{
    const one=prefs({sleepSchedule:'EARLY',studyEnvironment:'QUIET'})
    const partial=prefs({sleepSchedule:'EARLY',studyEnvironment:'SOCIAL'})
    expect(compatibility(one,partial)).toMatchObject({score:50,coverage:50,insufficient:false})
    expect(compatibility(prefs({sleepSchedule:'EARLY'}),prefs({sleepSchedule:'EARLY'}))).toMatchObject({score:null,coverage:25,insufficient:true})
  })
  it('does not score missing or flexible values as compatibility',()=>{
    const result=compatibility(prefs({sleepSchedule:'FLEXIBLE',studyEnvironment:null}),prefs({sleepSchedule:'EARLY',studyEnvironment:'QUIET'}))
    expect(result).toMatchObject({score:null,coverage:0,insufficient:true})
    expect(result.unknown).toEqual(['sleepSchedule','studyEnvironment','cleanliness','communication','socialInteraction','roomTemperature'])
  })
  it('recognizes a shared bilingual preference as partial compatibility',()=>{
    expect(compatibility(prefs({communication:'HINDI'}),prefs({communication:'BOTH'})).coverage).toBe(15)
    const result=compatibility(prefs({communication:'HINDI',sleepSchedule:'EARLY',studyEnvironment:'QUIET'}),prefs({communication:'BOTH',sleepSchedule:'EARLY',studyEnvironment:'QUIET'}))
    expect(result.score).toBe(94)
    expect(result.shared.find(item=>item.key==='communication')?.label).toBe('hindi')
  })
  it('validates bounded preference values and default-off discovery consent',()=>{
    expect(roommatePreferenceInput.parse({sleepSchedule:null,studyEnvironment:null,communication:null,cleanliness:null,socialInteraction:null,roomTemperature:null}).discoveryEnabled).toBe(false)
    expect(roommatePreferenceInput.safeParse({sleepSchedule:'CUSTOM',discoveryEnabled:true}).success).toBe(false)
  })
})

describe('post-stay feedback validation and reporting',()=>{
  it('accepts 1–5 ratings, not applicable values and the separate 0–10 recommendation scale',()=>{
    expect(feedbackInput.parse({cleanliness:5,notApplicable:['checkIn'],recommendation:10,comments:'Good'})).toMatchObject({cleanliness:5,recommendation:10})
    expect(feedbackInput.safeParse({cleanliness:6}).success).toBe(false)
    expect(feedbackInput.safeParse({checkIn:3,notApplicable:['checkIn']}).success).toBe(false)
  })
  it('calculates standard NPS using promoters minus detractors over recommendation responses',()=>{
    expect(netPromoterScore(7,2,10)).toBe(50)
    expect(netPromoterScore(0,0,0)).toBeNull()
  })
})
