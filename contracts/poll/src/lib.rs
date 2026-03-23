#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, Map, Symbol};

#[contract]
pub struct LivePollContract;

#[contractimpl]
impl LivePollContract {
    pub fn initialize(env: Env) {
        let tally: Map<u32, u32> = Map::new(&env);
        env.storage().instance().set(&symbol_short!("tally"), &tally);
    }

    pub fn vote(env: Env, voter: Address, option: u32) {
        voter.require_auth();
        
        let key = (voter.clone(), option);
        
        // Ensure voter hasn't voted for this specific option yet
        let has_voted: bool = env.storage().persistent().has(&key);
        assert!(!has_voted, "Already voted");
        
        // Save voter record for this option
        env.storage().persistent().set(&key, &true);
        
        // Update tally
        let mut tally: Map<u32, u32> = env.storage().instance().get(&symbol_short!("tally")).unwrap_or_else(|| Map::new(&env));
        let current_votes = tally.get(option).unwrap_or(0);
        let new_votes = current_votes + 1;
        tally.set(option, new_votes);
        env.storage().instance().set(&symbol_short!("tally"), &tally);
        
        // Emit an event for real-time tracking
        // Topics: (Symbol("VOTE"), option)
        // Data: new_votes
        env.events().publish((Symbol::new(&env, "VOTE"), option), new_votes);
    }
    
    pub fn get_tally(env: Env) -> Map<u32, u32> {
        env.storage().instance().get(&symbol_short!("tally")).unwrap_or_else(|| Map::new(&env))
    }
}
