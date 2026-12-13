import {spanish} from "./es.mjs"
export const domains = ['Ethical reasoning','Personal accountability','Conflict resolution','Financial literacy','Cooperation','Critical thinking','Perspective-taking','Professional responsibility','Digital safety','Community problem-solving']
const contexts = ['repair cooperative|cooperativa de reparación','catering team|empresa de catering','arts festival|festival de arte','neighborhood market|mercado local','community garden|huerto comunitario','sports club|club deportivo','book fair|feria del libro','design studio|estudio de diseño','music workshop|taller de música','bike shop|tienda de bicicletas']
// Facts, two defensible reasons, misconception, focused clarification.
const rows = [
['Your cousin bids for a contract you judge.','Disclose the relationship and recuse myself to protect fairness','Ask an independent panel to decide after disclosure','Keep quiet because I know the supplier','Who should decide the bid?'],
['A vendor offers you a gift before selection.','Decline and report it to prevent influence','Return it and request independent review to avoid bias','Accept because no promise was made','How would you handle the offer?'],
['You promised delivery today but need two days.','Warn the client now so they can adjust','Offer a revised schedule now to limit disruption','Wait for a complaint','What would you communicate and when?'],
['Your estimate omitted a fee.','Own the error and send a corrected total for approval','Pause billing and explain the difference before charging','Add it silently because the fee is real','What does the customer need before paying?'],
['Two leads blame each other for a missed pickup.','Hear both accounts to establish the timeline','Compare records together before assigning responsibility','Believe the louder person','How could you establish what happened?'],
['Two groups booked the same room.','Check constraints together to find a fair swap','Offer alternatives after hearing both needs','Choose the larger group automatically','How would you negotiate a solution?'],
['Offer A costs $90 plus $20 shipping. B costs $105 delivered. Goods match.','Choose B because it saves $5','B costs $105 against $110 for A','A is cheaper because $90 is lower','What are the delivered totals?'],
['Rent is $300 tomorrow. You have $320 and want an optional $50 upgrade.','Defer because only $20 remains after rent','Reserve rent first to avoid a $30 shortfall','Buy because $320 exceeds $50','What remains for rent?'],
['Two volunteers duplicate work while another task waits.','Agree on owners so every task is covered','Use a shared list to divide unfinished work','Let both finish the same work without discussion','How could the team coordinate?'],
['Only one person knows the closing routine and they leave soon.','Pair them with a backup to transfer skills','Test a checklist together so others can cover','Assume someone will figure it out','How will others learn the routine?'],
['A forwarded screenshot claims tomorrow is cancelled.','Check the dated official notice before sharing','Call the organizer directly to verify the claim','Forward because friends shared it','How could you verify the date?'],
['A supplier claims everyone loves its service based on two replies.','Seek a broader sample because two replies may be biased','Check independent feedback before generalizing','Treat two positive replies as proof','What evidence supports the generalization?'],
['A new member rarely speaks during fast meetings.','Ask privately what format would help without assuming why','Offer written input so there is another way to contribute','Assume silence means agreement','How can they express a preference?'],
['A visitor objects to a new schedule without explaining why.','Ask how the change affects them to understand constraints','Invite suggested times to learn what works','Dismiss the concern as resistance','How could you learn their needs?'],
['A manager asks you to certify an unchecked order.','Verify quantities before signing to preserve accuracy','Refer it to a qualified checker to avoid a false record','Sign because a manager asked','What justifies your signature?'],
['A client list was emailed to the wrong partner.','Report the incident promptly to contain exposure','Notify the privacy lead and request deletion to limit spread','Ignore it because the partner is familiar','How would you limit exposure?'],
['An urgent email asks for your login code.','Withhold the code and verify via a trusted channel','Report phishing without sharing the code to protect access','Reply because the logo matches','How will you verify the sender?'],
['A public link exposes a private roster.','Restrict access immediately to contain exposure','Revoke the link and notify the owner to prevent further access','Leave it because the URL is long','What would you change about access?'],
['A small grant can fund only one of three neighborhood proposals.','Publish criteria and seek input to compare needs fairly','Use an open vote after sharing tradeoffs to include residents','Choose my friend without consultation','How will residents participate?'],
['A queue blocks a shared entrance every Friday.','Pilot a new line with neighbors and measure waiting times','Test staggered arrivals and ask users about access','Move the queue to another doorway without checking','How would you test your solution?']
]
export const bank = contexts.flatMap((context,k)=>rows.map(([facts,a,b,c,hint],i)=>({
 id:'P'+String(k*20+i+1).padStart(3,'0'),version:1,status:'draft',family:i,domain:domains[i>>1],
 es:[context.split("|")[1]+": "+spanish[i][0],...spanish[i].slice(1)],
 difficulty:'foundation',facts:context.split('|')[0]+': '+facts,
 question:'What would you do and why?',clarification:hint,
 rubric:{version:1,acceptable:[a,b],misconceptions:[c],rule:'One point for either stated approach with reason. Other wording requires review.'},
 accessibility:'pending',cultural:'pending',linguistic:'pending'
})))
