import {domains} from './bank.mjs'
const text={type:'string',minLength:1}
const version={type:'integer',minimum:1}
const list=minItems=>({type:'array',items:text,minItems,uniqueItems:true})
const record=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)})
const rubric=record({version,acceptable:list(2),misconceptions:list(1),rule:text})
const approved={const:'approved'}
const scenario=record({id:text,version,status:approved,family:{type:'integer',minimum:0},domain:{enum:domains},
 difficulty:text,facts:text,question:text,clarification:text,es:list(5),rubric,
 accessibility:approved,cultural:approved,linguistic:approved})
console.log(JSON.stringify({$schema:'https://json-schema.org/draft/2020-12/schema',...scenario},null,2))
