import { normalizeExpenseDate } from './expenseDate.ts';
import { parseMoneyToCents } from './money.ts';
export type ReceiptLine = {text:string;x:number;y:number;width:number;height:number;confidence?:number};
export type ReceiptSuggestion = {merchant:string;date:string|null;total:string;warnings:string[];candidates:string[];notes:string};
export type ReceiptReview = {merchant:string;date:string;total:string;notes?:string};

/** Rejoin OCR columns into visual lines before interpreting receipt labels. */
export function receiptRows(lines:ReceiptLine[]):string[] {
  const groups:Array<{y:number;height:number;parts:ReceiptLine[]}>=[];
  for(const line of lines.filter(line=>line.text?.trim()).sort((a,b)=>a.y-b.y||a.x-b.x)) {
    const group=groups.find(row=>Math.abs((row.y+row.height/2)-(line.y+line.height/2))<Math.max(.006,Math.min(row.height,line.height)*.55));
    if(group) group.parts.push(line);else groups.push({y:line.y,height:line.height,parts:[line]});
  }
  return groups.map(group=>group.parts.sort((a,b)=>a.x-b.x).map(line=>line.text.trim()).join(' '));
}
function amount(text:string):string|null {
  const value=text.replace(/[\s$€£]/g,'').replace(/,/g,'');
  const cents=parseMoneyToCents(value);
  return cents!==null&&cents<=999999999? (cents/100).toFixed(2):null;
}
function dateFromRows(rows:string[]):{date:string|null;ambiguous:boolean} {
  for(const row of rows) {
    const iso=row.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
    if(iso){const date=normalizeExpenseDate(`${iso[1]}-${iso[2].padStart(2,'0')}-${iso[3].padStart(2,'0')}`);if(date)return {date,ambiguous:false};}
    const local=row.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](20\d{2}|\d{2})\b/);
    if(local){const a=Number(local[1]),b=Number(local[2]),year=local[3].length===2?'20'+local[3]:local[3];const month=a>12?b:a,day=a>12?a:b;
      const date=normalizeExpenseDate(`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`);if(date)return {date,ambiguous:a<=12&&b<=12&&a!==b};}
    const named=row.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})[,]?\s+(20\d{2})\b/i);
    if(named){const month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(named[1].slice(0,3).toLowerCase())+1;const date=normalizeExpenseDate(`${named[3]}-${String(month).padStart(2,'0')}-${named[2].padStart(2,'0')}`);if(date)return {date,ambiguous:false};}
  }
  return {date:null,ambiguous:false};
}
export function parseReceipt(lines:ReceiptLine[]|string):ReceiptSuggestion {
  const rows=typeof lines==='string'?lines.split(/\r?\n/).map(row=>row.trim()).filter(Boolean):receiptRows(lines);
  const warnings:string[]=[];
  const subtotalNotes=rows.flatMap((row,index)=>{
    const label=/\bsub\s*total\b/i.exec(row);if(!label)return [];
    const tail=row.slice(label.index+label[0].length);
    const match=tail.match(/[-−]?\s*[$€£]?\s*\d[\d,.]*[.,]\d{2}\b/)??rows[index+1]?.match(/^\s*([-−]?\s*[$€£]?\s*\d[\d,.]*[.,]\d{2})\s*$/);
    return match?[`Receipt subtotal: ${match[0].trim()}`]:[];
  });
  const merchant=rows.slice(0,10).find(row=>/[A-Za-z]{2}/.test(row)&&!/^\d/.test(row)&&!/(thank you|welcome|receipt|invoice|subtotal|total|tax|cashier|tel\b|phone|www\.|https?:|customer copy|store\s*#)/i.test(row))?.slice(0,80)??'';
  const foundDate=dateFromRows(rows);
  if(!merchant)warnings.push('Merchant not found. Enter the name or a description.');
  if(!foundDate.date)warnings.push('Date not found. Confirm the date below.');
  if(foundDate.ambiguous)warnings.push('Check the date: month/day was assumed.');
  const candidates:Array<{value:string;score:number;index:number}>=[];
  rows.forEach((row,index)=>{
    if(/\b(sub\s*total|subtotal|tax|tip|gratuity|change|cash|tender|savings|discount|balance forward)\b/i.test(row)&&!/\b(grand total|amount due|total paid|amount paid)\b/i.test(row))return;
    const label=/\b(grand\s+total|amount\s+due|balance\s+due|total\s+paid|amount\s+paid|total)\b/i.exec(row);
    if(!label)return;
    const tail=row.slice(label.index+label[0].length);
    if(/-\s*[$€£]?\s*\d|\(\s*[$€£]?\s*\d/.test(tail)){warnings.push("A refund or negative total was found. Enter the expense amount manually.");return;}
    const matches=[...tail.matchAll(/(?:[$€£]\s*)?\d{1,3}(?:,\d{3})*\.\d{2}\b|(?:[$€£]\s*)?\d+\.\d{2}\b/g)];
    let raw=matches.at(-1)?.[0];
    if(!raw){const whole=tail.trim().match(/^[:\s$]*([0-9]+)$/);raw=whole?.[1];}
    // Some recognizers emit the amount on its own line immediately below TOTAL.
    if(!raw&&index+1<rows.length&&/^[$\s]*\d+(?:,\d{3})*\.\d{2}$/.test(rows[index+1]))raw=rows[index+1];
    const value=raw?amount(raw):null;if(value)candidates.push({value,score:/grand|amount due|balance due/i.test(label[0])?3:2,index});
  });
  candidates.sort((a,b)=>b.score-a.score||b.index-a.index);
  const unique=[...new Set(candidates.map(candidate=>candidate.value))];
  if(rows.some(row=>/\b(refund|credit note|return receipt)\b/i.test(row)))warnings.push('A refund or credit receipt was found. Enter an expense manually.');
  let total=warnings.some(warning=>warning.startsWith('A refund'))?'':unique[0]??'';
  if(unique.length>1)warnings.push('Multiple totals found. Check the final amount, including any tip.');
  if(!total)warnings.push('Total not found. Enter the final amount.');
  if(rows.some(row=>/[€£]|\b(EUR|GBP|CAD|AUD|JPY|INR)\b/i.test(row))){total='';warnings.push('This receipt may use another currency. Enter the amount in dollars; SweetMate does not convert currencies.');}
  return {merchant,date:foundDate.date,total,warnings,candidates:unique,notes:[...new Set(subtotalNotes)].join("\n")};
}
export function validateReceiptReview(review:ReceiptReview):string|null {
  if(!review.merchant.trim())return 'Enter a merchant or description.';
  if(!normalizeExpenseDate(review.date))return 'Choose a valid receipt date.';
  if(parseMoneyToCents(review.total)===null)return 'Enter a positive total with at most two decimal places.';
  return null;
}


/** Append confirmed receipt notes without overwriting or repeating an existing block. */
export function appendReceiptNotes(existing:string, receiptNotes:string|undefined):string {
  const addition=receiptNotes?.trim();
  if(!addition)return existing;
  const existingLines=new Set(existing.split(/\r?\n/).map(line=>line.trim()));
  const fresh=addition.split(/\r?\n/).filter(line=>!existingLines.has(line.trim())).join('\n');
  return fresh?[existing.trimEnd(),fresh].filter(Boolean).join('\n\n'):existing;
}
