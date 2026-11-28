import {expect,test} from "bun:test";
import {currencyFractionDigits,parseMarketMajorAmount,marketMajorAmount} from "../packages/contracts/src/market-money";
test("currency-specific exact money conversion never assumes every currency has cents",()=>{
 expect(currencyFractionDigits("XOF")).toBe(0);
 expect(parseMarketMajorAmount("GHS","12.34")).toBe(1234);
 expect(parseMarketMajorAmount("NGN","12.34")).toBe(1234);
 expect(parseMarketMajorAmount("XOF","1234")).toBe(1234);
 expect(marketMajorAmount("XOF",1234)).toBe("1234");
 expect(marketMajorAmount("GHS",1)).toBe("0.01");
 expect(marketMajorAmount("NGN",1234)).toBe("12.34");
 for(const input of ["1.00","1.5","1e3","-1","01","Infinity","9007199254740992"])expect(()=>parseMarketMajorAmount("XOF",input)).toThrow();
 expect(()=>parseMarketMajorAmount("GHS","0.001")).toThrow();
 expect(()=>parseMarketMajorAmount("USD","1")).toThrow();
 expect(()=>marketMajorAmount("GHS",1.5)).toThrow();
 expect(parseMarketMajorAmount("NGN",marketMajorAmount("NGN",Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
});
