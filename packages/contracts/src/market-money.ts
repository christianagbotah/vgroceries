/** Exact decimal/minor-unit conversion, separate from provider-specific API encodings.
 * Not yet a foreign-market price book or an authorization to charge.
 */
export type SupportedMarketCurrency="GHS"|"NGN"|"XOF";
export function currencyFractionDigits(currency:string):0|2 {
 if(currency==="GHS"||currency==="NGN")return 2;
 if(currency==="XOF")return 0;
 throw new RangeError("Unsupported market currency");
}
export function parseMarketMajorAmount(currency:string,value:string):number{
 const digits=currencyFractionDigits(currency);
 const pattern=digits===0?/^(?:0|[1-9]\d*)$/:/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;
 if(value.length>32||!pattern.test(value))throw new RangeError("Invalid currency amount");
 const [whole,fraction=""]=value.split(".");
 const minor=BigInt(whole)*BigInt(10)**BigInt(digits)+(fraction?BigInt(fraction.padEnd(digits,"0")):BigInt(0));
 if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw new RangeError("Currency amount out of range");
 return Number(minor);
}
export function marketMajorAmount(currency:string,minor:number):string{
 const digits=currencyFractionDigits(currency);
 if(!Number.isSafeInteger(minor)||minor<0)throw new RangeError("Invalid minor amount");
 const value=String(minor);
 if(digits===0)return value;
 const padded=value.padStart(3,"0");
 return padded.slice(0,-2)+"."+padded.slice(-2);
}
