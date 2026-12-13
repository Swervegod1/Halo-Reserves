// Local constrained-response adapter. Arbitrary prose always goes to review.
export function evaluate({id,rubric}, transcript) {
 const answer=transcript.at(-1).trim().toLowerCase().replace(/[.!]$/,'')
 const match=list=>list.find(x=>x.toLowerCase()===answer)
 const good=match(rubric.acceptable), bad=match(rubric.misconceptions)
 return {questionId:id,rubricVersion:rubric.version,result:good?'CORRECT':bad?'INCORRECT':'REVIEW_REQUIRED',
 matched:good?[good]:[],missing:good?[]:rubric.acceptable,
 explanation:good?'Reason given: '+good:bad?'Consider instead: '+rubric.acceptable[0]:'No exact rubric match.',
 reviewReason:good||bad?null:'Needs independent interpretation'}
}
export function validate(q,history,value){
 if(JSON.stringify(evaluate(q,history))!==JSON.stringify(value)) throw Error('Invalid evaluation')
 return value.result
}
