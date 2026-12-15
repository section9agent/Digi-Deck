// (Digi-Deck) the one helper SSEQPlayer uses from in_xsf's framework convert.h
#pragma once
#include <type_traits>
struct ConvertFuncs {
  template<typename T> static constexpr typename std::underlying_type<T>::type ToIntegral(T t) { return static_cast<typename std::underlying_type<T>::type>(t); }
};
